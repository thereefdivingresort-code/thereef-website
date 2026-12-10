/* 預訂頁送單（S4）：把預訂表單整理成 POST /api/public/orders 的內容，送到後台 Worker。
   只在 PAYMENT_LIVE = true 時由 booking.js／ld-booking.js 呼叫；目前（送審版）PAYMENT_LIVE = false，不會送任何東西。
   總價、項目價格一律由伺服器用 pricing.js＋prices.json 重算；這裡送的 lines 只有 { id, a, b }（品項代號與數量），不含金額。
   Worker 網址讀頁面內嵌的 #avail-config（來自 src/_data/site.json 的 api.base），不寫死。 */
(function (root) {
  "use strict";
  function base() {
    var el = typeof document !== "undefined" && document.getElementById("avail-config");
    if (!el) return "";
    try { return (JSON.parse(el.textContent).base || "").replace(/\/+$/, ""); } catch (e) { return ""; }
  }
  // 表單裡找欄位的值（去前後空白）
  function val(form, name) {
    var el = form.elements[name];
    return el && typeof el.value === "string" ? el.value.trim() : "";
  }
  // 假欄位（honeypot）：真人看不到也不會填；機器人亂填，伺服器就假裝成功、什麼都不建
  function mountHoneypot(form) {
    if (form.elements.website) return;
    var wrap = document.createElement("div");
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.cssText = "position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden";
    wrap.innerHTML = '<label>Website<input type="text" name="website" tabindex="-1" autocomplete="off" value=""></label>';
    form.appendChild(wrap);
  }
  // ctx：{ brand, date, lang, lines:[{id,a,b,...}] }
  function collect(form, ctx) {
    var participants = [];
    for (var i = 2; i < 40; i++) {
      var n = val(form, "p" + i + "_name");
      if (!form.elements["p" + i + "_name"]) break;
      if (n || val(form, "p" + i + "_birthday")) participants.push({ name: n, birthday: val(form, "p" + i + "_birthday") });
    }
    var src = "";
    try { src = new URLSearchParams(location.search).get("src") || ""; } catch (e) { /* 沒有就空 */ }
    return {
      brand: ctx.brand, date: ctx.date, lang: ctx.lang === "en" ? "en" : "zh",
      lines: (ctx.lines || []).map(function (L) { return { id: L.id, a: L.a | 0, b: L.b | 0 }; }),
      contact: {
        name: val(form, "name"), phone: val(form, "phone"), email: val(form, "email"), birthday: val(form, "birthday"),
        emergencyName: val(form, "emergencyName"), emergencyPhone: val(form, "emergencyPhone"),
      },
      participants: participants, note: val(form, "note"), source: src || null, website: val(form, "website"),
    };
  }
  // 送出；成功回傳 { order_no, total, ... }，失敗 reject { status, code, message }
  function submit(payload) {
    var url = base();
    if (!url || typeof fetch !== "function") return Promise.reject({ status: 0, code: "no_api", message: "線上預訂暫時無法使用，請加 LINE 預訂。" });
    return fetch(url + "/api/public/orders", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok && j.ok) return j;
        throw { status: r.status, code: j.error || "error", message: j.message || "送出失敗，請稍後再試，或加 LINE 預訂。" };
      });
    }, function () { throw { status: 0, code: "network", message: "網路連不上，請稍後再試，或加 LINE 預訂。" }; });
  }
  var api = { collect: collect, submit: submit, mountHoneypot: mountHoneypot };
  root.ReefOrder = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
