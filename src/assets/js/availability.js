/* 預訂頁名額查詢（S3）：選了出發日期後，向後台 Worker 問「這一天有沒有開梯次、還剩幾位」。
   規則（Ambre 12/10 說「用完整梯次」；沒梯次時不擋，避免後台還沒建梯次整站就不能訂）：
   - 同館、同項目、同一天「已經有梯次」，而且（梯次關閉，或剩餘名額少於你選的人數）→ 擋下並提示。
   - 那一天沒有這個項目的梯次 → 不擋（名額由後台建了梯次才管）。
   - 查不到（網路、Worker 掛了、沒設定網址）→ 不擋；真正的名額檢查在下單時由伺服器原子處理（S4）。
   預訂頁（booking.js、ld-booking.js）每次更新購物車時呼叫 ReefAvail.sync(brand, date, lines)，
   往下一步前呼叫 ReefAvail.blockMessage() 取得提示（沒有就是空字串）。lines 的格式跟 window.__reefOrder.lines 一樣：{ id, a, b }。 */
(function (root) {
  "use strict";
  var TTL = 20000; // 同一天的名額在記憶體裡放 20 秒，不要每次按鍵都查
  var cache = {};  // "GI|2026-12-20" → { at, sessions } 或 { at, pending, sessions: null }
  var state = { key: "", msg: "" };
  var cfg = { base: "", names: {}, lang: "zh" };

  function el() { return typeof document === "undefined" ? null : document; }
  function init() {
    var d = el();
    if (!d) return;
    var s = d.getElementById("avail-config");
    if (s) { try { var c = JSON.parse(s.textContent); cfg.base = c.base || ""; } catch (e) { /* 設定壞了就當沒設定 */ } }
    cfg.lang = d.documentElement.lang === "en" ? "en" : "zh";
  }
  function t(zh, en) { return cfg.lang === "en" ? en : zh; }

  // 把購物車列轉成「項目 → 人數」；同一項目多列就加總
  function wanted(lines, pricing, items) {
    var out = {};
    (lines || []).forEach(function (L) {
      var it = items[L.id];
      if (!it) return;
      var n = pricing.people(it, L.a, L.b);
      if (n > 0) out[L.id] = (out[L.id] || 0) + n;
    });
    return out;
  }
  // 核心判斷（純函式，Node 測試也用）：回傳第一個擋下的原因，沒有就回 null
  // sessions＝API 回的 [{item_code,start_date,start_time,remaining,is_open}]
  function evaluate(sessions, date, want, nameOf) {
    var ids = Object.keys(want);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], need = want[id];
      var same = (sessions || []).filter(function (s) { return s.item_code === id && s.start_date === date; });
      if (!same.length) continue; // 沒有梯次：不擋
      var openOnes = same.filter(function (s) { return s.is_open; });
      if (!openOnes.length) return { id: id, reason: "closed", need: need, remaining: 0 };
      var best = Math.max.apply(null, openOnes.map(function (s) { return s.remaining; }));
      // 同一天同項目有多個時段：只要有一個時段放得下就不擋（選時段是 LINE／下單後確認）
      if (best < need) return { id: id, reason: "full", need: need, remaining: best };
    }
    return null;
  }
  function messageFor(block, nameOf, date) {
    if (!block) return "";
    var name = nameOf(block.id);
    if (block.reason === "closed") {
      return t("「" + name + "」" + date + " 已經不開放預訂，請改選其他日期，或加 LINE 詢問。",
        "“" + name + "” is not open for booking on " + date + ". Please pick another date or ask us on LINE.");
    }
    if (block.remaining <= 0) {
      return t("「" + name + "」" + date + " 已額滿，請改選其他日期，或加 LINE 詢問。",
        "“" + name + "” is fully booked on " + date + ". Please pick another date or ask us on LINE.");
    }
    return t("「" + name + "」" + date + " 只剩 " + block.remaining + " 位，你選了 " + block.need + " 位，請減少人數、改選其他日期，或加 LINE 詢問。",
      "Only " + block.remaining + " spot(s) left for “" + name + "” on " + date + ", you chose " + block.need + ". Please reduce the group size, pick another date, or ask us on LINE.");
  }

  function load(brand, date, done) {
    var key = brand + "|" + date, c = cache[key], now = Date.now();
    if (c && c.sessions && now - c.at < TTL) { done(); return; }
    if (c && c.pending) { c.waiters.push(done); return; }
    if (!cfg.base || typeof fetch !== "function") { done(); return; }
    var entry = { at: now, pending: true, sessions: c ? c.sessions : null, waiters: [done] };
    cache[key] = entry;
    var url = cfg.base.replace(/\/+$/, "") + "/api/public/availability?brand=" + encodeURIComponent(brand) + "&from=" + date + "&to=" + date;
    fetch(url, { headers: { accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { entry.sessions = j.sessions || []; entry.at = Date.now(); })
      .catch(function () { entry.sessions = null; entry.at = Date.now(); }) // 查不到就不擋
      .then(function () { entry.pending = false; var w = entry.waiters; entry.waiters = []; w.forEach(function (f) { f(); }); });
  }

  // 預訂頁呼叫：每次購物車或日期改變。回呼 onChange(msg) 讓頁面把提示顯示出來。
  function sync(brand, date, lines, onChange) {
    var P = root.ReefPricing, d = el();
    if (!P || !date || !d) { state = { key: "", msg: "" }; if (onChange) onChange(""); return; }
    var dataEl = d.getElementById("price-data");
    var items = dataEl ? P.index(JSON.parse(dataEl.textContent)) : {};
    var want = wanted(lines, P, items);
    var nameOf = function (id) { return (items[id] && items[id].name) || id; };
    if (!Object.keys(want).length) { state = { key: "", msg: "" }; if (onChange) onChange(""); return; }
    var key = brand + "|" + date;
    load(brand, date, function () {
      var c = cache[key];
      var block = c && c.sessions ? evaluate(c.sessions, date, want, nameOf) : null;
      state = { key: key, msg: messageFor(block, nameOf, date) };
      if (onChange) onChange(state.msg);
    });
  }
  function blockMessage() { return state.msg; }

  var api = { sync: sync, blockMessage: blockMessage, evaluate: evaluate, wanted: wanted, messageFor: messageFor, _init: init, _cfg: cfg, _reset: function () { cache = {}; state = { key: "", msg: "" }; } };
  root.ReefAvail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") init();
})(typeof window !== "undefined" ? window : globalThis);
