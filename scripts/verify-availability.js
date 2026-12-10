// 名額判斷自動檢查（不開瀏覽器）：availability.js 的判斷規則＋pricing.js 的 people()。
const assert = require("assert");
const prices = require("../src/_data/prices.json");
const P = require("../src/assets/js/pricing.js");
const A = require("../src/assets/js/availability.js");
const items = P.index(prices);
const nameOf = (id) => items[id].name;
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("✓", name); };

ok("people：體驗潛水 3 人＝3", () => assert.equal(P.people(items.dsd, 0, 3), 3));
ok("people：Fun Dive 岸潛 2 人 × 3 支＝2 人", () => assert.equal(P.people(items["fun-shore"], 2, 3), 2));
ok("people：套裝 2 組雙人＋1 單人＝5 人", () => assert.equal(P.people(items["pkg-dsd"], 2, 1), 5));
ok("people：房、車、裝備、升等、加床不佔名額", () => ["room-double", "scooter", "gear-light", "up-dsd", "room-quad-extra"].forEach((id) => {
  assert.equal(P.people(items[id], 1, 4), 0, id);
}));

const S = (item_code, start_date, remaining, is_open = true, start_time = null) => ({ item_code, start_date, start_time, remaining, is_open });
const D = "2026-12-20";
ok("沒有梯次 → 不擋", () => assert.equal(A.evaluate([], D, { dsd: 2 }, nameOf), null));
ok("別的日期有梯次、這天沒有 → 不擋", () => assert.equal(A.evaluate([S("dsd", "2026-12-21", 0)], D, { dsd: 2 }, nameOf), null));
ok("別的項目額滿、這個項目沒梯次 → 不擋", () => assert.equal(A.evaluate([S("ow", D, 0)], D, { dsd: 2 }, nameOf), null));
ok("剩餘足夠 → 不擋", () => assert.equal(A.evaluate([S("dsd", D, 5)], D, { dsd: 5 }, nameOf), null));
ok("剩餘不足 → 擋（full）", () => assert.deepEqual(A.evaluate([S("dsd", D, 1)], D, { dsd: 2 }, nameOf), { id: "dsd", reason: "full", need: 2, remaining: 1 }));
ok("額滿 → 擋", () => assert.equal(A.evaluate([S("dsd", D, 0)], D, { dsd: 1 }, nameOf).remaining, 0));
ok("梯次關閉 → 擋（closed）", () => assert.equal(A.evaluate([S("dsd", D, 9, false)], D, { dsd: 1 }, nameOf).reason, "closed"));
ok("同天兩個時段，一個滿一個有位 → 不擋", () => assert.equal(A.evaluate([S("dsd", D, 0, true, "09:00"), S("dsd", D, 4, true, "14:00")], D, { dsd: 3 }, nameOf), null));
ok("同天兩個時段，一個關閉一個額滿 → 擋", () => assert.equal(A.evaluate([S("dsd", D, 0, true, "09:00"), S("dsd", D, 9, false, "14:00")], D, { dsd: 1 }, nameOf).reason, "full"));
ok("提示文字含項目名、日期與剩餘", () => {
  const m = A.messageFor({ id: "dsd", reason: "full", need: 4, remaining: 2 }, nameOf, D);
  assert.ok(m.includes("體驗潛水") && m.includes(D) && m.includes("2") && m.includes("4"), m);
});
ok("wanted：同項目多列加總、不佔名額的項目忽略", () => {
  const w = A.wanted([{ id: "dsd", a: 0, b: 2 }, { id: "dsd", a: 0, b: 1 }, { id: "room-double", a: 0, b: 3 }, { id: "fun-shore", a: 2, b: 3 }], P, items);
  assert.deepEqual(w, { dsd: 3, "fun-shore": 2 });
});
console.log(`\n名額判斷：全部 ${n} 項通過。`);
