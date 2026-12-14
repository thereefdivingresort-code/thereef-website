// S4：公開下單 POST /api/public/orders 的測試（用 node:sqlite 模擬 D1，價格用跟網站同一份 pricing.js＋prices.json）
import test from "node:test";
import assert from "node:assert/strict";
import prices from "../../src/_data/prices.json" with { type: "json" };
import Pricing from "../../src/assets/js/pricing.js";
import worker from "../src/index.js";
import { makeDb } from "./d1-shim.mjs";
import { taipei } from "../src/http.js";

const SITE = "https://divegreenisland.com";
const ORIGIN = "https://api.test";
const TODAY = taipei().ymd;
const addDays = (ymd, n) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const DATE = addDays(TODAY, 30);
const DAY = taipei().ymdCompact;
let ipSeq = 0;

let seq = 0;
function setup(extraEnv = {}) {
  seq = 0;
  const { db, raw } = makeDb();
  const env = { DB: db, SESSION_SECRET: "test-secret-0123456789", ORDERS_OPEN: "true", ...extraEnv };
  async function post(body, { origin = SITE, ip, type = "application/json", raw: rawBody } = {}) {
    const headers = { "content-type": type, "cf-connecting-ip": ip || `10.0.0.${++ipSeq}` };
    if (origin) headers.origin = origin;
    const res = await worker.fetch(new Request(ORIGIN + "/api/public/orders", { method: "POST", headers, body: rawBody ?? JSON.stringify(body) }), env);
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* */ }
    return { status: res.status, data, text, headers: res.headers };
  }
  return { env, raw, db, post };
}
function addSession(raw, { brand = "GI", item = "dsd", date = DATE, cap = 6, reserved = 0, open = 1, time = null } = {}) {
  const r = raw.prepare("INSERT INTO sessions (brand, item_code, title, start_date, start_time, capacity, reserved, is_open) VALUES (?,?,?,?,?,?,?,?)")
    .run(brand, item, "梯次", date, time, cap, reserved, open);
  return Number(r.lastInsertRowid);
}
const contact = { name: "王小明", phone: "0912-345-678", email: "Test@Example.com", birthday: "1990-01-01", emergencyName: "王媽媽／母親", emergencyPhone: "0922-333-444" };
// 每一筆預設換一個電話／Email（同一人最多 2 筆待付款，見下面的測試）；每個測試的第一筆維持原本的資料
const nextContact = () => (seq++ === 0 ? contact : { ...contact, phone: "0933-" + String(100000 + seq).slice(-6), email: `t${seq}@example.com` });
const body = (over = {}) => ({
  brand: "GI", date: DATE, lang: "zh", contact: nextContact(), participants: [{ name: "王小華", birthday: "1992-02-02" }],
  lines: [{ id: "dsd", a: 0, b: 2 }], note: "近視 400 度", source: "IG-PIN", payment_method: "transfer", website: "", ...over,
});
const reserved = (raw, id) => raw.prepare("SELECT reserved FROM sessions WHERE id = ?").get(id).reserved;
const count = (raw, table) => raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test("下單開關：ORDERS_OPEN 不是 true 一律 503", async () => {
  const { post, raw } = setup({ ORDERS_OPEN: "false" });
  const r = await post(body());
  assert.equal(r.status, 503);
  assert.equal(r.data.error, "orders_closed");
  assert.equal(count(raw, "orders"), 0);
  assert.equal((await setup({ ORDERS_OPEN: undefined }).post(body())).status, 503);
});

test("成功下單：伺服器重算總價、編號 GI＋日期＋流水號、寫入項目與紀錄、不回個資", async () => {
  const { post, raw } = setup();
  const lines = [{ id: "dsd", a: 0, b: 2 }, { id: "fun-shore", a: 2, b: 3 }, { id: "pkg-dsd", a: 1, b: 1 }, { id: "room-double", a: 0, b: 2 }];
  // 前端亂報金額也沒用：總價只看 lines
  const r = await post(body({ lines, total: 1, amount: 1, total_amount: 1 }));
  assert.equal(r.status, 201, r.text);
  // 預期金額用目前的價目表（prices.json）＋計價程式算，這樣後台改價、網站同步新價格之後這個測試不會壞；
  // 計價程式本身對不對，由根目錄 npm test 的 32 題驗算表把關。
  const px = Pricing.index(prices);
  const want = lines.map((l) => Pricing.calc(px[l.id], l.a, l.b));
  assert.equal(r.data.total, want.reduce((a, b) => a + b, 0));
  assert.equal(r.data.order_no, `GI${DAY}-0001`);
  assert.equal(r.data.pax, 3, "pax＝各項目人數的最大值：體驗潛水 2、Fun Dive 2、套裝（1 組雙人＋1 單人）3");
  // pay_token 是隨機十六進位字串，可能剛好含「0912」，所以先拿掉再檢查有沒有洩漏個資
  assert.doesNotMatch(JSON.stringify({ ...r.data, pay_token: undefined }), /test@example\.com|王小明|0912/);
  const o = raw.prepare("SELECT * FROM orders").get();
  assert.equal(o.total_amount, r.data.total);
  assert.equal(o.status, "pending");
  assert.equal(o.contact_email, "test@example.com", "email 一律小寫");
  assert.equal(o.payment_method, "transfer");
  assert.equal(o.source, "IG-PIN");
  assert.deepEqual(JSON.parse(o.details).others, [{ name: "王小華", birthday: "1992-02-02" }]);
  const items = raw.prepare("SELECT item_code, quantity, unit_price, line_total, participants FROM order_items ORDER BY id").all();
  assert.equal(items.length, 4);
  assert.equal(items.reduce((s, i) => s + i.line_total, 0), o.total_amount);
  assert.deepEqual({ ...items[1] }, { item_code: "fun-shore", quantity: 6, unit_price: px["fun-shore"].tiers[1], line_total: want[1], participants: 2 });
  const ev = raw.prepare("SELECT kind, actor FROM order_events ORDER BY id").all();
  assert.deepEqual(ev.map((e) => ({ ...e })), [{ kind: "created", actor: "system" }, { kind: "email", actor: "system" }], "沒設定寄信服務：新訂單通知只記錄在紀錄裡");
  // 第二筆同館同日 → 0002；龍洞館另外從 0001
  assert.equal((await post(body())).data.order_no, `GI${DAY}-0002`);
  const ld = await post(body({ brand: "LD", lines: [{ id: "dsd", a: 0, b: 1 }] }));
  assert.equal(ld.data.order_no, `LD${DAY}-0001`);
  assert.equal(ld.data.total, px.dsd.price);
});

test("pax：取各項目人數的最大值（至少 1）", async () => {
  const { post } = setup();
  const r = await post(body({ lines: [{ id: "dsd", a: 0, b: 2 }, { id: "pkg-dsd", a: 1, b: 1 }] }));
  assert.equal(r.data.pax, 3);
  assert.equal((await post(body({ lines: [{ id: "scooter", a: 0, b: 2 }] }))).data.pax, 1);
});

test("佔名額：有梯次才佔、剩餘不足 409 且不留任何東西（含訂單編號不跳號）", async () => {
  const { post, raw } = setup();
  const sid = addSession(raw, { item: "dsd", cap: 3, reserved: 0 });
  const r1 = await post(body({ lines: [{ id: "dsd", a: 0, b: 2 }] }));
  assert.equal(r1.status, 201);
  assert.equal(reserved(raw, sid), 2);
  assert.equal(raw.prepare("SELECT session_id FROM order_items").get().session_id, sid);
  const r2 = await post(body({ lines: [{ id: "dsd", a: 0, b: 2 }] }));
  assert.equal(r2.status, 409);
  assert.equal(r2.data.error, "sold_out");
  assert.equal(reserved(raw, sid), 2);
  assert.equal(count(raw, "orders"), 1);
  const r3 = await post(body({ lines: [{ id: "dsd", a: 0, b: 1 }] }));
  assert.equal(r3.status, 201);
  assert.equal(r3.data.order_no, `GI${DAY}-0002`, "被擋掉的那次不會用掉編號");
  assert.equal(reserved(raw, sid), 3);
  // 剛好額滿後再訂 1 位
  assert.equal((await post(body({ lines: [{ id: "dsd", a: 0, b: 1 }] }))).status, 409);
});

test("梯次關閉 409；別天或別項目的梯次不影響；沒有梯次不佔位也能訂", async () => {
  const { post, raw } = setup();
  addSession(raw, { item: "dsd", open: 0, cap: 9 });
  assert.equal((await post(body())).status, 409);
  addSession(raw, { item: "ow", cap: 0 });                          // 別的項目額滿
  addSession(raw, { item: "dsd", date: addDays(DATE, 1), cap: 0 }); // 別天額滿
  const { post: post2, raw: raw2 } = setup();
  addSession(raw2, { item: "ow", cap: 0 });
  addSession(raw2, { item: "dsd", date: addDays(DATE, 1), cap: 0 });
  const r = await post2(body());
  assert.equal(r.status, 201);
  assert.equal(raw2.prepare("SELECT session_id FROM order_items").get().session_id, null);
});

test("館別分開：LD 的梯次不會被 GI 的訂單佔用", async () => {
  const { post, raw } = setup();
  const gi = addSession(raw, { brand: "GI", item: "dsd", cap: 5 });
  const ld = addSession(raw, { brand: "LD", item: "dsd", cap: 5 });
  assert.equal((await post(body({ brand: "LD", lines: [{ id: "dsd", a: 0, b: 2 }] }))).status, 201);
  assert.equal(reserved(raw, ld), 2);
  assert.equal(reserved(raw, gi), 0);
});

test("多個項目：其中一個額滿整筆都不成立，其他梯次的佔位也不留", async () => {
  const { post, raw } = setup();
  const a = addSession(raw, { item: "dsd", cap: 9 });
  const b = addSession(raw, { item: "ow", cap: 1 });
  const r = await post(body({ lines: [{ id: "dsd", a: 0, b: 2 }, { id: "ow", a: 0, b: 2 }] }));
  assert.equal(r.status, 409);
  assert.equal(reserved(raw, a), 0);
  assert.equal(reserved(raw, b), 0);
  assert.equal(count(raw, "orders"), 0);
});

test("搶位（讀到有位、寫入時剛好被別人訂走）：保險絲讓整批回滾", async () => {
  const { post, raw, env } = setup();
  const a = addSession(raw, { item: "dsd", cap: 9 });
  const b = addSession(raw, { item: "ow", cap: 5 });
  const realBatch = env.DB.batch.bind(env.DB);
  // 模擬：我們讀完梯次之後、batch 之前，另一個人把 ow 的名額訂光了
  env.DB.batch = async (stmts) => { raw.prepare("UPDATE sessions SET reserved = capacity WHERE id = ?").run(b); return realBatch(stmts); };
  const r = await post(body({ lines: [{ id: "dsd", a: 0, b: 2 }, { id: "ow", a: 0, b: 2 }] }));
  assert.equal(r.status, 409);
  assert.equal(r.data.error, "sold_out");
  assert.equal(reserved(raw, a), 0, "第一個梯次的佔位回滾");
  assert.equal(count(raw, "orders"), 0);
  assert.equal(count(raw, "order_items"), 0);
  assert.equal(count(raw, "reserve_guard"), 0);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM order_counters").get().n, 0, "取號也回滾");
});

test("成功後保險絲表是空的", async () => {
  const { post, raw } = setup();
  addSession(raw, { item: "dsd", cap: 9 });
  assert.equal((await post(body())).status, 201);
  assert.equal(count(raw, "reserve_guard"), 0);
});

test("同時 12 筆搶 3 個名額：剛好 3 筆成功、編號 0001–0003 不重複、不超賣", async () => {
  const { post, raw } = setup();
  const sid = addSession(raw, { item: "dsd", cap: 3 });
  const res = await Promise.all(Array.from({ length: 12 }, () => post(body({ lines: [{ id: "dsd", a: 0, b: 1 }] }))));
  const okRes = res.filter((r) => r.status === 201), full = res.filter((r) => r.status === 409);
  assert.equal(okRes.length, 3);
  assert.equal(full.length, 9);
  assert.deepEqual(okRes.map((r) => r.data.order_no).sort(), [1, 2, 3].map((n) => `GI${DAY}-000${n}`));
  assert.equal(reserved(raw, sid), 3);
  assert.equal(count(raw, "orders"), 3);
});

test("來源檢查：不在名單、沒有 Origin 都 403；名單內網站有 CORS 標頭", async () => {
  const { post, raw } = setup();
  assert.equal((await post(body(), { origin: "https://evil.example" })).status, 403);
  assert.equal((await post(body(), { origin: null })).status, 403);
  assert.equal(count(raw, "orders"), 0);
  const ok = await post(body(), { origin: "https://thereefdivingresort-code.github.io" });
  assert.equal(ok.status, 201);
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://thereefdivingresort-code.github.io");
});

test("honeypot 有填：回成功但什麼都不建；Content-Type 不是 JSON 被擋；壞 JSON 400", async () => {
  const { post, raw } = setup();
  const r = await post(body({ website: "http://spam.example" }));
  assert.equal(r.status, 200);
  assert.equal(r.data.order_no, null);
  assert.equal(count(raw, "orders"), 0);
  assert.equal((await post(null, { type: "text/plain", raw: "x" })).status, 415);
  assert.equal((await post(null, { raw: "{not json" })).status, 400);
  assert.equal((await post(null, { raw: "[]" })).status, 400);
  assert.equal((await post(null, { raw: JSON.stringify({ pad: "x".repeat(40000) }) })).status, 413);
});

test("速率限制：同一個 IP 超過 8 次回 429，換 IP 不受影響；窗過了就重算", async () => {
  const { post, raw, env } = setup();
  const ip = "203.0.113.9";
  for (let i = 0; i < 8; i++) assert.equal((await post(body(), { ip })).status, 201, "第 " + (i + 1) + " 次");
  const r = await post(body(), { ip });
  assert.equal(r.status, 429);
  assert.equal(r.data.error, "rate_limited");
  assert.equal((await post(body(), { ip: "203.0.113.10" })).status, 201);
  assert.equal(count(raw, "orders"), 9);
  // 資料庫只存雜湊，不存原始 IP
  assert.doesNotMatch(JSON.stringify(raw.prepare("SELECT key FROM rate_limits").all()), /203\.0\.113/);
  // 時間窗過了（把這個 IP 的窗編號改成舊的）→ 重新計算
  raw.prepare("UPDATE rate_limits SET bucket = bucket - 5 WHERE key LIKE 'ip:%'").run();
  assert.equal((await post(body(), { ip })).status, 201);
});

test("欄位驗證：各種不合法的輸入都 400，而且不會建訂單", async () => {
  const { post, raw } = setup();
  const cases = {
    "沒選項目": { lines: [] },
    "數量 0": { lines: [{ id: "dsd", a: 0, b: 0 }] },
    "不認得的項目": { lines: [{ id: "free-lunch", a: 0, b: 1 }] },
    "龍洞館不提供住宿": { brand: "LD", lines: [{ id: "room-double", a: 0, b: 1 }] },
    "負數": { lines: [{ id: "dsd", a: 0, b: -1 }] },
    "小數": { lines: [{ id: "dsd", a: 0, b: 1.5 }] },
    "字串數量": { lines: [{ id: "dsd", a: 0, b: "2" }] },
    "數量太大": { lines: [{ id: "dsd", a: 0, b: 201 }] },
    "館別錯": { brand: "TR" },
    "日期已過": { date: addDays(TODAY, -1) },
    "日期太遠": { date: addDays(TODAY, 800) },
    "日期不存在": { date: "2026-02-31" },
    "Email 壞": { contact: { ...contact, email: "not-an-email" } },
    "Email 含角括號": { contact: { ...contact, email: "a<b>@example.com" } },
    "手機壞": { contact: { ...contact, phone: "abc" } },
    "沒姓名": { contact: { ...contact, name: "   " } },
    "生日是未來": { contact: { ...contact, birthday: addDays(TODAY, 5) } },
    "沒緊急聯絡人": { contact: { ...contact, emergencyName: "" } },
    "參加者沒生日": { participants: [{ name: "A", birthday: "" }] },
    "參加者太多": { participants: Array.from({ length: 30 }, () => ({ name: "A", birthday: "1990-01-01" })) },
    "項目太多": { lines: Array.from({ length: 41 }, () => ({ id: "dsd", a: 0, b: 1 })) },
  };
  for (const [name, over] of Object.entries(cases)) {
    const r = await post(body(over));
    assert.equal(r.status, 400, name + "：" + r.text);
  }
  assert.equal(count(raw, "orders"), 0);
});

test("文字欄位會被清理：控制字元去掉、過長截斷；備註只存字串；來源不合格式存空值", async () => {
  const { post, raw } = setup();
  const r = await post(body({
    contact: { ...contact, name: "王\u0000小\n明" + "x".repeat(200) }, note: "<script>alert(1)</script>\u0007" + "y".repeat(900),
    source: "bad source!", payment_method: "bitcoin",
  }));
  assert.equal(r.status, 201, r.text);
  const o = raw.prepare("SELECT contact_name, note, source, payment_method FROM orders").get();
  assert.ok(o.contact_name.length <= 60 && !/[\u0000-\u001f]/.test(o.contact_name), o.contact_name);
  assert.ok(o.note.length <= 500);
  assert.equal(o.note.startsWith("<script>"), true, "不改內容、顯示端負責 escape（後台已做）");
  assert.equal(o.source, null);
  assert.equal(o.payment_method, null);
});

test("SQL 注入字串只會被當成文字存起來", async () => {
  const { post, raw } = setup();
  const r = await post(body({ contact: { ...contact, name: "Robert'); DROP TABLE orders;--" } }));
  assert.equal(r.status, 201);
  assert.equal(raw.prepare("SELECT contact_name FROM orders").get().contact_name, "Robert'); DROP TABLE orders;--");
});

test("預檢請求：POST 與 content-type 允許給名單內的網站", async () => {
  const { env } = setup();
  const res = await worker.fetch(new Request(ORIGIN + "/api/public/orders", { method: "OPTIONS", headers: { origin: SITE, "access-control-request-method": "POST" } }), env);
  assert.equal(res.status, 204);
  assert.match(res.headers.get("access-control-allow-methods"), /POST/);
  assert.match(res.headers.get("access-control-allow-headers"), /content-type/);
});

test("防假訂單：同一支電話或同一個 Email 最多 2 筆待付款（兩館合計）；取消後可以再下（Ambre 12/15）", async () => {
  const { post, raw } = setup();
  const same = { ...contact, phone: "+886 955-111-222", email: "Same@Example.com" };
  assert.equal((await post(body({ contact: same }))).status, 201);
  const ld = await post(body({ contact: { ...same, email: "other@example.com" }, brand: "LD", lines: [{ id: "dsd", a: 0, b: 1 }] }));
  assert.equal(ld.status, 201, ld.text);
  const byPhone = await post(body({ contact: { ...same, phone: "0955-111-222", email: "x@example.com" } }));
  assert.equal(byPhone.status, 409);
  assert.equal(byPhone.data.error, "too_many_pending");
  // Email：第一筆 + 這一筆＝2 筆同 Email → 第三筆同 Email 被擋（電話不同也一樣）
  assert.equal((await post(body({ contact: { ...same, phone: "0977-000-000", email: "same@example.com" } }))).status, 201);
  const byEmail = await post(body({ contact: { ...same, phone: "0988-000-000", email: "SAME@example.com" } }));
  assert.equal(byEmail.data.error, "too_many_pending");
  raw.prepare("UPDATE orders SET status = 'cancelled' WHERE id = (SELECT MIN(id) FROM orders)").run();
  assert.equal((await post(body({ contact: { ...same, email: "z@example.com" } }))).status, 201, "取消一筆後同電話可以再下");
  assert.equal((await post(body({ contact: { ...contact, phone: "0966-222-333", email: "new@example.com" } }))).status, 201);
});
