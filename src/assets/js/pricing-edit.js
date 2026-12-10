/* 改價規則（後台「價格與課程」編輯用）。網站不載入這支；後台 Worker 和同步腳本 scripts/sync-prices.js 共用，
   所以「哪些欄位能改、怎麼檢查、價格改了之後說明文字怎麼跟著變」只寫在這裡。
   只能改數字（單價、套裝雙人／單人價、級距每人價）；項目名稱、計價方式、新增或刪除項目不在這裡改。

   值的形狀（依 method）：
     fixed → { price }
     pair  → { price（雙人每人）, single（單人） }
     tier  → { tiers: [1 人, 2 人, 3 人, 4 人以上] }（每人價）
   map＝{ 項目 id: 值 }。 */
(function (root) {
  const MAX = 500000;        // 單一價格上限（避免多打 0）
  const WARN_PCT = 30;       // 調幅超過這個百分比，只提醒不擋
  const nf = (n) => Number(n).toLocaleString("en-US");
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function valuesOf(item) {
    if (item.method === "tier") return { tiers: item.tiers.slice() };
    if (item.method === "pair") return { price: item.price, single: item.single };
    return { price: item.price };
  }
  function labelsOf(item) {
    if (item.method === "tier") return { tiers: ["1 人", "2 人", "3 人", "4 人以上"] };
    if (item.method === "pair") return { price: "雙人每人", single: "單人" };
    return { price: "單價" };
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // 把輸入整理成只含該項目允許欄位的整數；格式不對回傳 { error }
  function clean(item, v) {
    const want = valuesOf(item);
    const out = {};
    for (const k of Object.keys(want)) {
      if (!v || v[k] === undefined) return { error: `${item.name}：缺少「${k}」` };
      if (k === "tiers") {
        if (!Array.isArray(v.tiers) || v.tiers.length !== want.tiers.length) return { error: `${item.name}：級距要有 ${want.tiers.length} 格` };
        out.tiers = v.tiers.map(Number);
      } else out[k] = Number(v[k]);
    }
    for (const k of Object.keys(v || {})) if (!(k in want)) return { error: `${item.name}：不能改「${k}」` };
    return { values: out };
  }

  function errorsOf(item, vals) {
    const errs = [];
    const nums = vals.tiers ? vals.tiers : Object.values(vals);
    for (const n of nums) {
      if (!Number.isInteger(n)) { errs.push(`${item.name}：價格要是整數（不能有小數或空白）`); return errs; }
      if (n < 1 || n > MAX) errs.push(`${item.name}：價格 ${nf(n)} 不合理（要在 1 到 ${nf(MAX)} 之間）`);
    }
    if (vals.tiers) {
      for (let i = 1; i < vals.tiers.length; i++) {
        if (vals.tiers[i] > vals.tiers[i - 1]) { errs.push(`${item.name}：人數越多每人價不能越貴（第 ${i + 1} 格比前一格高）`); break; }
      }
    }
    if (item.method === "pair" && vals.single < vals.price) errs.push(`${item.name}：單人價不能比雙人每人價低`);
    return errs;
  }

  // 改完數字後，連帶要更新的欄位（price、priceFrom、說明文字）
  function applyVals(item, vals) {
    const it = clone(item);
    if (it.method === "tier") {
      it.tiers = vals.tiers.slice();
      it.price = it.tiers[0];
      it.priceFrom = Math.min(...it.tiers);
      const last = it.tiers.length;
      it.tierNote = it.tiers.map((t, i) => `${i + 1 === last ? last + " 人以上" : (i + 1) + " 人"} ${nf(t)}`).join("／") + "（每人）";
    } else if (it.method === "pair") {
      it.price = vals.price;
      it.single = vals.single;
      if (typeof it.note === "string") it.note = it.note.replace(/雙人每人 [\d,]+/, "雙人每人 " + nf(vals.price)).replace(/單人 [\d,]+/, "單人 " + nf(vals.single));
    } else it.price = vals.price;
    return it;
  }

  function itemsOf(data) { const m = {}; data.groups.forEach((g) => g.items.forEach((i) => (m[i.id] = i))); return m; }
  function currentMap(data) { const m = {}; for (const [id, it] of Object.entries(itemsOf(data))) m[id] = valuesOf(it); return m; }
  function applyMap(data, map) {
    const out = clone(data);
    out.groups.forEach((g) => { g.items = g.items.map((it) => (map[it.id] ? applyVals(it, map[it.id]) : it)); });
    return out;
  }

  // 清理並檢查一整份草稿（只留有改的項目）。回傳 { map, errors }
  function normalize(data, draftMap) {
    const items = itemsOf(data);
    const map = {};
    const errors = [];
    for (const [id, v] of Object.entries(draftMap || {})) {
      const it = items[id];
      if (!it) { errors.push(`找不到項目「${id}」`); continue; }
      const c = clean(it, v);
      if (c.error) { errors.push(c.error); continue; }
      if (same(c.values, valuesOf(it))) continue; // 沒改就不算
      const e = errorsOf(it, c.values);
      if (e.length) { errors.push(...e); continue; }
      map[id] = c.values;
    }
    return { map, errors };
  }

  function changesOf(data, map) {
    const items = itemsOf(data);
    const out = [];
    for (const [id, vals] of Object.entries(map)) {
      const it = items[id];
      const old = valuesOf(it);
      const lab = labelsOf(it);
      for (const k of Object.keys(vals)) {
        const olds = k === "tiers" ? old.tiers : [old[k]];
        const news = k === "tiers" ? vals.tiers : [vals[k]];
        news.forEach((n, i) => {
          if (n === olds[i]) return;
          out.push({ id, name: it.name, label: k === "tiers" ? lab.tiers[i] : lab[k], old: olds[i], new: n, pct: Math.round(((n - olds[i]) / olds[i]) * 100) });
        });
      }
    }
    return out;
  }

  /* 試算：data＝目前價目表、map＝草稿、tests＝price-tests.json、P＝ReefPricing。
     回傳 { ok, errors, warnings, changes, affected }。affected＝受影響的驗算情境（改價前後金額）。 */
  function check(data, map, tests, P) {
    const norm = normalize(data, map);
    const errors = norm.errors.slice();
    const warnings = [];
    const changes = changesOf(data, norm.map);
    if (!Object.keys(norm.map).length && !errors.length) errors.push("草稿裡沒有任何價格修改");
    for (const c of changes) if (Math.abs(c.pct) >= WARN_PCT) warnings.push(`${c.name}（${c.label}）調幅 ${c.pct > 0 ? "+" : ""}${c.pct}%（${nf(c.old)} → ${nf(c.new)}），請再確認有沒有多打或少打一個 0`);
    const next = applyMap(data, norm.map);
    const oldItems = itemsOf(data), newItems = itemsOf(next);
    // 逐一檢查改過的項目：各種人數、數量算出來都要是不為負的整數；級距項目人數多總價不能變少
    for (const id of Object.keys(norm.map)) {
      const it = newItems[id];
      let prevTotal = -1;
      for (let a = 1; a <= 8; a++) for (let b = 1; b <= 4; b++) {
        const v = P.calc(it, a, b);
        if (!Number.isInteger(v) || v < 0) errors.push(`${it.name}：算出來的金額不正常（${a}、${b} → ${v}）`);
        if (it.method === "tier" && b === 1) {
          if (v < prevTotal) errors.push(`${it.name}：${a} 人的總價比 ${a - 1} 人還少，請檢查級距`);
          prevTotal = v;
        }
      }
    }
    const affected = [];
    const got = {};
    for (const c of tests.cases) {
      const oi = oldItems[c.id], ni = newItems[c.id];
      if (!oi || !ni) continue;
      const nv = P.calc(ni, c.a, c.b);
      got[c.no] = nv;
      if (norm.map[c.id]) affected.push({ no: c.no, name: c.name, old: P.calc(oi, c.a, c.b), now: nv });
    }
    for (const c of tests.combos) {
      const parts = c.parts.map((p) => got[p]);
      if (parts.some((x) => x === undefined)) continue;
      const nv = parts.reduce((s, x) => s + x, 0);
      if (nv !== c.expect) affected.push({ no: c.no, name: c.name, old: c.expect, now: nv });
    }
    return { ok: errors.length === 0, errors, warnings, changes, affected, map: norm.map };
  }

  // 驗算表（price-tests.json）跟著新價格更新預期值：只動「價格有改的項目」的情境，以及用到這些情境的組合；
  // 沒改價的項目維持原本的預期值，所以計價程式（pricing.js）寫壞了還是會被抓到。
  function rebaseTests(tests, oldData, newData, P) {
    const oldItems = itemsOf(oldData), newItems = itemsOf(newData);
    const t = clone(tests);
    const moved = new Set();
    for (const c of t.cases) {
      const o = oldItems[c.id], n = newItems[c.id];
      if (!o || !n || same(valuesOf(o), valuesOf(n))) continue;
      c.expect = P.calc(n, c.a, c.b);
      moved.add(c.no);
    }
    const byNo = {};
    t.cases.forEach((c) => (byNo[c.no] = c.expect));
    for (const c of t.combos) {
      if (!c.parts.some((p) => moved.has(p))) continue;
      c.expect = c.parts.reduce((s, p) => s + (byNo[p] || 0), 0);
    }
    return t;
  }

  const api = { MAX, WARN_PCT, valuesOf, labelsOf, same, clean, errorsOf, applyVals, applyMap, itemsOf, currentMap, normalize, changesOf, check, rebaseTests };
  root.ReefPricingEdit = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
