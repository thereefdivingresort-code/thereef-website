// 客人查訂單：POST /api/public/order-status（訂單編號＋電話末 4 碼）
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { makeDb } from "./d1-shim.mjs";
import { PUBLIC_STATUS, normalizeOrderNo } from "../src/routes/order-status.js";

const SITE = "https://divegreenisland.com";
let ipSeq = 0;

function setup() {
  const { db, raw } = makeDb();
  const env = { DB: db, SESSION_SECRET: "test-secret-0123456789", ORDERS_OPEN: "false" };
  const insert = (order_no, status = "pending", phone = "+886 912-345-678", brand = order_no.slice(0, 2)) =>
    raw.prepare(`INSERT INTO orders (order_no, brand, status, travel_date, contact_name, contact_email, contact_phone, lang, total_amount, pax)
                 VALUES (?, ?, ?, '2027-01-20', '王小明', 'a@b.com', ?, 'zh', 5000, 2)`).run(order_no, brand, status, phone);
  async function q(body, { origin = SITE, ip, type = "application/json" } = {}) {
    const headers = { "content-type": type, "cf-connecting-ip": ip || `10.1.0.${++ipSeq}` };
    if (origin) headers.origin = origin;
    const res = await worker.fetch(new Request("https://api.test/api/public/order-status", { method: "POST", headers, body: JSON.stringify(body) }), env);
    const text = await res.text();
    return { status: res.status, data: JSON.parse(text), text, headers: res.headers };
  }
  return { env, raw, insert, q };
}

test("編號＋末 4 碼都對：只回編號、館別、出發日、狀態；不回個資與金額", async () => {
  const { insert, q } = setup();
  insert("GI20261210-0001");
  const r = await q({ order_no: "gi20261210-0001", phone_last4: "5678" });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.data, { ok: true, order_no: "GI20261210-0001", brand: "GI", travel_date: "2027-01-20", status: "pending", sub: null });
  assert.doesNotMatch(r.text, /王小明|a@b\.com|0912|5000/);
  assert.equal(r.headers.get("access-control-allow-origin"), SITE);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("編號不打「-」、有空白也查得到；龍洞館 LD 也可以", async () => {
  const { insert, q } = setup();
  insert("LD20261207-0003", "paid", "0922 333 444");
  const r = await q({ order_no: " LD 202612070003 ", phone_last4: "3444" });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.data.status, "paid");
  assert.equal(r.data.brand, "LD");
});

test("電話錯、編號不存在：回一樣的 404，分不出是哪個錯", async () => {
  const { insert, q } = setup();
  insert("GI20261210-0001");
  const wrong = await q({ order_no: "GI20261210-0001", phone_last4: "0000" });
  const none = await q({ order_no: "GI20261210-0099", phone_last4: "5678" });
  assert.equal(wrong.status, 404);
  assert.equal(none.status, 404);
  assert.equal(wrong.text, none.text);
});

test("7 種狀態對應 3 種（Ambre 12/14）", async () => {
  const { insert, q } = setup();
  const want = { pending: ["pending", null], paid: ["paid", null], reschedule: ["paid", null], completed: ["paid", null],
    refund_req: ["paid", "refund_processing"], refunded: ["cancelled", null], cancelled: ["cancelled", null] };
  assert.deepEqual(Object.keys(PUBLIC_STATUS).sort(), Object.keys(want).sort());
  let n = 0;
  for (const [st, [s, sub]] of Object.entries(want)) {
    const no = `GI20261210-${String(++n).padStart(4, "0")}`;
    insert(no, st);
    const r = await q({ order_no: no, phone_last4: "5678" });
    assert.equal(r.status, 200, st + " " + r.text);
    assert.equal(r.data.status, s, st);
    assert.equal(r.data.sub, sub, st);
  }
});

test("格式不對 → 400；別的網站來源 → 403；不是 JSON → 415", async () => {
  const { q } = setup();
  assert.equal((await q({ order_no: "XX123", phone_last4: "5678" })).status, 400);
  assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: "56a8" })).status, 400);
  assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: "5678" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: "5678" }, { origin: null })).status, 403);
  assert.equal((await q({}, { type: "text/plain" })).status, 415);
});

test("同一張訂單錯 4 次還是「查不到」，第 5 次就鎖住；換 IP 也一樣", async () => {
  const { insert, q } = setup();
  insert("GI20261210-0001");
  for (let i = 0; i < 4; i++) assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: String(1000 + i) })).status, 404);
  const fifth = await q({ order_no: "GI20261210-0001", phone_last4: "1004" });
  assert.equal(fifth.status, 429);
  assert.equal(fifth.data.error, "locked");
  const right = await q({ order_no: "GI20261210-0001", phone_last4: "5678" });
  assert.equal(right.data.error, "locked");
});

test("同一個 IP 10 分鐘最多 15 次", async () => {
  const { q } = setup();
  for (let i = 0; i < 15; i++) {
    const r = await q({ order_no: `GI20261210-${String(i + 1).padStart(4, "0")}`, phone_last4: "1111" }, { ip: "10.9.9.9" });
    assert.equal(r.status, 404);
  }
  assert.equal((await q({ order_no: "GI20261210-0100", phone_last4: "1111" }, { ip: "10.9.9.9" })).status, 429);
});

test("編號整理：大小寫、空白、有沒有 -", () => {
  assert.equal(normalizeOrderNo("gi20261210-0001"), "GI20261210-0001");
  assert.equal(normalizeOrderNo("LD 2026 1207 0001"), "LD20261207-0001");
  assert.equal(normalizeOrderNo("GI2026121-0001"), null);
  assert.equal(normalizeOrderNo(123), null);
});

test("同一張訂單 24 小時內錯 5 次 → 鎖 24 小時，連對的也不給查；24 小時後解鎖（Ambre 12/15）", async () => {
  const { insert, q } = setup();
  insert("GI20261210-0001");
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  try {
    const wrong = () => q({ order_no: "GI20261210-0001", phone_last4: "0000" });
    for (let i = 0; i < 3; i++) assert.equal((await wrong()).status, 404);
    now += 5 * 3600e3; // 分散在 24 小時內也算
    assert.equal((await wrong()).status, 404);
    const fifth = await wrong();
    assert.equal(fifth.data.error, "locked");
    now += 23 * 3600e3;
    assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: "5678" })).data.error, "locked");
    now += 2 * 3600e3;
    const after = await q({ order_no: "GI20261210-0001", phone_last4: "5678" });
    assert.equal(after.status, 200, after.text);
  } finally { Date.now = real; }
});

test("錯的次數超過 24 小時就重算", async () => {
  const { insert, q } = setup();
  insert("GI20261210-0001");
  const real = Date.now; let now = real(); Date.now = () => now;
  try {
    for (let i = 0; i < 4; i++) assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: "0000" })).status, 404);
    now += 25 * 3600e3;
    for (let i = 0; i < 4; i++) assert.equal((await q({ order_no: "GI20261210-0001", phone_last4: "0000" })).status, 404);
  } finally { Date.now = real; }
});

test("不存在的編號錯 5 次也一樣被鎖（看不出編號是不是真的）", async () => {
  const { q } = setup();
  for (let i = 0; i < 4; i++) assert.equal((await q({ order_no: "GI20261210-0777", phone_last4: "1234" })).status, 404);
  assert.equal((await q({ order_no: "GI20261210-0777", phone_last4: "1234" })).data.error, "locked");
});

test("下單回傳保留到：一般 48 小時，出發日在 3 天內 24 小時", async () => {
  const { holdUntil } = await import("../src/expire.js");
  assert.equal(holdUntil("2026-12-14T15:40:00Z", "2027-01-20"), "2026-12-16T15:40:00Z");
  assert.equal(holdUntil("2026-12-14T15:40:00Z", "2026-12-17"), "2026-12-15T15:40:00Z"); // 台灣 12/14 下單，12/17 出發＝3 天內
  assert.equal(holdUntil("2026-12-14T15:40:00Z", "2026-12-18"), "2026-12-16T15:40:00Z");
  assert.equal(holdUntil("2026-12-14T16:30:00Z", "2026-12-18"), "2026-12-15T16:30:00Z"); // 台灣已是 12/15
});
