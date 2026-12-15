// S5：PAYUNi 加解密／簽章、建立付款單、付款通知回寫（冪等）、信件（Mailer 介面＋預設不寄）。
// 注意：這裡沒有 PAYUNi 官方測試向量（官方文件與 SDK 原始碼本次讀不到），加解密格式依兩個第三方來源核對；
// 測試用 Node 內建 crypto（另一套實作）交叉驗證格式，並用假金鑰。真金鑰、沙盒實測要等 PAYUNi 審核後由 Ambre 提供。
import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHash } from "node:crypto";
import worker from "../src/index.js";
import { makeDb } from "./d1-shim.mjs";
import { taipei } from "../src/http.js";
import { buildQuery, decryptInfo, encryptInfo, hashInfo, merTradeNoOf, verifyNotify } from "../src/payuni.js";
import { renderMail } from "../src/mail-templates.js";

const KEY = "12345678901234567890123456789012"; // 32 字元（假的）
const IV = "1234567890123456";                   // 16 字元（假的）
const MER = "TESTMER001";
const SITE = "https://divegreenisland.com";
const API = "https://api.test";
const DATE = (() => { const d = new Date(taipei().ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 20); return d.toISOString().slice(0, 10); })();

test("加密格式：跟 Node crypto（獨立實作）互通，格式＝hex(base64(密文):::base64(tag))", async () => {
  const params = { MerID: MER, MerTradeNo: "GI202612100001", TradeAmt: 5000, Timestamp: 1765350000, ProdDesc: "綠芙 潛水 & more", UsrMail: "a+b@example.com" };
  const info = await encryptInfo(params, KEY, IV);
  assert.match(info, /^[0-9a-f]+$/);
  // 用 Node crypto 解
  const text = Buffer.from(info, "hex").toString("utf8");
  const [c, t] = text.split(":::");
  const d = createDecipheriv("aes-256-gcm", Buffer.from(KEY, "utf8"), Buffer.from(IV, "utf8"));
  d.setAuthTag(Buffer.from(t, "base64"));
  const plain = Buffer.concat([d.update(Buffer.from(c, "base64")), d.final()]).toString("utf8");
  assert.equal(plain, buildQuery(params));
  assert.ok(plain.includes("ProdDesc=%E7%B6%A0%E8%8A%99") && plain.includes("a%2Bb%40example.com"), plain);
  // 反向：Node crypto 加密 → 我們的程式解
  const ci = createCipheriv("aes-256-gcm", Buffer.from(KEY, "utf8"), Buffer.from(IV, "utf8"));
  const body = "Status=SUCCESS&TradeStatus=1&TradeAmt=5000";
  const cipher = Buffer.concat([ci.update(body, "utf8"), ci.final()]);
  const theirs = Buffer.from(`${cipher.toString("base64")}:::${ci.getAuthTag().toString("base64")}`, "utf8").toString("hex");
  assert.deepEqual(await decryptInfo(theirs, KEY, IV), { Status: "SUCCESS", TradeStatus: "1", TradeAmt: "5000" });
  // 來回
  assert.deepEqual(await decryptInfo(info, KEY, IV), Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])));
});

test("HashInfo＝SHA-256(HashKey＋EncryptInfo＋HashIV) 的大寫十六進位；金鑰錯或被改動會解不開", async () => {
  const info = await encryptInfo({ a: 1 }, KEY, IV);
  const h = await hashInfo(info, KEY, IV);
  assert.equal(h, createHash("sha256").update(KEY + info + IV).digest("hex").toUpperCase());
  assert.match(h, /^[0-9A-F]{64}$/);
  await assert.rejects(decryptInfo(info, "x".repeat(32), IV));
  const flipped = info.slice(0, 10) + (info[10] === "0" ? "1" : "0") + info.slice(11);
  await assert.rejects(decryptInfo(flipped, KEY, IV));
  await assert.rejects(encryptInfo({ a: 1 }, "short", IV), /32/);
  await assert.rejects(encryptInfo({ a: 1 }, KEY, "short"), /16/);
});

// ---------- 付款流程 ----------
function setup(extra = {}) {
  const { db, raw } = makeDb();
  const sent = [];
  const env = { DB: db, SESSION_SECRET: "s".repeat(24), ORDERS_OPEN: "true", PAYUNI_MERCHANT_ID: MER, PAYUNI_HASH_KEY: KEY, PAYUNI_HASH_IV: IV, __mailer: { name: "fake", async send(m) { sent.push(m); return { sent: true }; } }, ...extra };
  let n = 0;
  async function req(method, path, body, { origin = SITE, form = false } = {}) {
    const headers = { "cf-connecting-ip": "10.1.0." + (++n) };
    if (origin) headers.origin = origin;
    let payload;
    if (body !== undefined) {
      if (form) { headers["content-type"] = "application/x-www-form-urlencoded"; payload = new URLSearchParams(body).toString(); }
      else { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
    }
    const res = await worker.fetch(new Request(API + path, { method, headers, body: payload, redirect: "manual" }), env);
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch { /* */ }
    return { status: res.status, data, text, headers: res.headers };
  }
  const order = async (over = {}) => {
    const r = await req("POST", "/api/public/orders", {
      brand: "GI", date: DATE, lang: "zh", contact: { name: "王小明", phone: "0912-345-678", email: "Test@Example.com", birthday: "1990-01-01", emergencyName: "媽", emergencyPhone: "0922-333-444" },
      participants: [], lines: [{ id: "dsd", a: 0, b: 2 }], website: "", ...over,
    });
    assert.equal(r.status, 201, r.text);
    return r.data;
  };
  // 假的 PAYUNi：用同一組金鑰簽通知
  async function notifyBody(fields) {
    const EncryptInfo = await encryptInfo(fields, KEY, IV);
    return { Status: fields.Status || "SUCCESS", MerID: fields.MerID, EncryptInfo, HashInfo: await hashInfo(EncryptInfo, KEY, IV) };
  }
  const events = (id) => raw.prepare("SELECT kind, text FROM order_events WHERE order_id = ? ORDER BY id").all(id).map((e) => ({ ...e }));
  return { env, raw, req, order, sent, notifyBody, events };
}
const okNotify = (o, extra = {}) => ({ Status: "SUCCESS", MerID: MER, MerTradeNo: merTradeNoOf(o.order_no), TradeNo: "PU2026121000001", TradeAmt: o.total, TradeStatus: "1", ...extra });

test("下單後建立付款單：要出示付款憑證；回傳的欄位簽章與內容正確", async () => {
  const { req, order, raw } = setup();
  const o = await order();
  assert.match(o.pay_token, /^[0-9a-f]{32}$/);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM orders WHERE pay_token_hash = ?").get(o.pay_token).n, 0, "資料庫不存原始憑證");
  assert.equal((await req("POST", "/api/public/pay", { order_no: o.order_no, pay_token: "0".repeat(32) })).status, 404);
  assert.equal((await req("POST", "/api/public/pay", { order_no: o.order_no })).status, 400);
  assert.equal((await req("POST", "/api/public/pay", { order_no: o.order_no, pay_token: o.pay_token }, { origin: "https://evil.example" })).status, 403);
  const r = await req("POST", "/api/public/pay", { order_no: o.order_no, pay_token: o.pay_token });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.data.action, "https://api.payuni.com.tw/api/upp");
  const f = r.data.fields;
  assert.equal(f.MerID, MER); assert.equal(f.Version, "1.0");
  assert.equal(f.HashInfo, await hashInfo(f.EncryptInfo, KEY, IV));
  const inner = await decryptInfo(f.EncryptInfo, KEY, IV);
  assert.equal(inner.MerTradeNo, o.order_no.replace("-", ""));
  assert.equal(inner.TradeAmt, String(o.total)); // 金額＝伺服器算出的訂單總價（價目表改了也成立）
  assert.ok(o.total > 0);
  assert.equal(inner.UsrMail, "test@example.com");
  assert.equal(inner.NotifyURL, API + "/api/payuni/notify");
  assert.doesNotMatch(r.text, new RegExp(KEY));
  // 已付款／已取消的訂單不能再建付款單
  raw.prepare("UPDATE orders SET status = 'cancelled'").run();
  assert.equal((await req("POST", "/api/public/pay", { order_no: o.order_no, pay_token: o.pay_token })).status, 409);
});

test("沒設定 PAYUNI 金鑰：付款單與通知都不啟用", async () => {
  const { req, order } = setup({ PAYUNI_HASH_KEY: undefined });
  const o = await order();
  assert.equal((await req("POST", "/api/public/pay", { order_no: o.order_no, pay_token: o.pay_token })).status, 503);
  assert.equal((await req("POST", "/api/payuni/notify", { EncryptInfo: "00", HashInfo: "00" }, { origin: null, form: true })).status, 503);
});

test("付款通知：驗簽通過 → 自動改已付款＋記錄＋寄確認信；重複通知不重複處理、不重複寄信", async () => {
  const { req, order, raw, notifyBody, events, sent } = setup();
  const o = await order();
  const id = raw.prepare("SELECT id FROM orders").get().id;
  sent.length = 0;
  const body = await notifyBody(okNotify(o));
  const r1 = await req("POST", "/api/payuni/notify", body, { origin: null, form: true });
  assert.equal(r1.status, 200);
  assert.equal(r1.text, "1|OK");
  const row = raw.prepare("SELECT status, paid_at, payment_method, pay_ref FROM orders").get();
  assert.equal(row.status, "paid"); assert.equal(row.payment_method, "payuni"); assert.equal(row.pay_ref, "PU2026121000001"); assert.ok(row.paid_at);
  const ev1 = events(id);
  assert.ok(ev1.some((e) => e.kind === "payment" && e.text.includes("自動改為已付款")));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "test@example.com");
  assert.match(sent[0].subject, /預訂成功 GI\d{8}-0001/);
  // 重複通知（PAYUNi 重送）
  const r2 = await req("POST", "/api/payuni/notify", body, { origin: null, form: true });
  assert.equal(r2.status, 200);
  assert.equal(raw.prepare("SELECT status FROM orders").get().status, "paid");
  assert.equal(events(id).length, ev1.length, "重複通知不新增紀錄");
  assert.equal(sent.length, 1, "不重複寄信");
  // 同時兩筆一樣的通知也只會生效一次
  const { req: req2, order: order2, raw: raw2, notifyBody: nb2, sent: sent2 } = setup();
  const o2 = await order2(); sent2.length = 0;
  const b2 = await nb2(okNotify(o2));
  const rs = await Promise.all([1, 2, 3].map(() => req2("POST", "/api/payuni/notify", b2, { origin: null, form: true })));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200]);
  assert.equal(raw2.prepare("SELECT COUNT(*) AS n FROM order_events WHERE kind='payment'").get().n, 1);
  assert.equal(sent2.length, 1);
});

test("付款通知：簽章錯、內容被改、金額不符、商店代號不符、找不到訂單 → 不改任何東西", async () => {
  const { req, order, raw, notifyBody, events } = setup();
  const o = await order();
  const id = raw.prepare("SELECT id FROM orders").get().id;
  const before = events(id).length;
  const good = await notifyBody(okNotify(o));
  const post = (b) => req("POST", "/api/payuni/notify", b, { origin: null, form: true });
  assert.equal((await post({ ...good, HashInfo: "A".repeat(64) })).status, 400);
  assert.equal((await post({ ...good, EncryptInfo: good.EncryptInfo.slice(0, -2) + "00" })).status, 400);
  assert.equal((await post({ Status: "SUCCESS" })).status, 400);
  assert.equal((await post(await notifyBody(okNotify(o, { MerID: "OTHER" })))).status, 400);
  assert.equal((await post(await notifyBody(okNotify(o, { MerTradeNo: "GI209912319999" })))).status, 404);
  const amt = await post(await notifyBody(okNotify(o, { TradeAmt: 1 })));
  assert.equal(amt.status, 400);
  assert.equal(raw.prepare("SELECT status FROM orders").get().status, "pending");
  assert.equal(events(id).length, before + 1, "只有金額不符會留一筆人工確認紀錄");
  assert.ok(events(id).at(-1).text.includes("不符"));
  // 用別的金鑰簽的假通知
  const evil = await encryptInfo(okNotify(o), "k".repeat(32), IV);
  assert.equal((await post({ Status: "SUCCESS", MerID: MER, EncryptInfo: evil, HashInfo: await hashInfo(evil, "k".repeat(32), IV) })).status, 400);
  assert.equal(raw.prepare("SELECT status FROM orders").get().status, "pending");
});

test("付款通知：付款失敗只記錄、訂單仍待付款；已取消的訂單收到付款只記錄不改狀態", async () => {
  const { req, order, raw, notifyBody, events } = setup();
  const o = await order();
  const id = raw.prepare("SELECT id FROM orders").get().id;
  const post = (b) => req("POST", "/api/payuni/notify", b, { origin: null, form: true });
  assert.equal((await post(await notifyBody(okNotify(o, { Status: "FAIL", TradeStatus: "0" })))).status, 200);
  assert.equal(raw.prepare("SELECT status FROM orders").get().status, "pending");
  assert.ok(events(id).at(-1).text.includes("付款未成功"));
  raw.prepare("UPDATE orders SET status = 'cancelled'").run();
  assert.equal((await post(await notifyBody(okNotify(o)))).status, 200);
  assert.equal(raw.prepare("SELECT status FROM orders").get().status, "cancelled");
  assert.ok(events(id).at(-1).text.includes("需要人工處理"));
});

test("客人付完導回：驗簽後 303 導回對應館別的預訂頁；驗不過導回預訂頁", async () => {
  const { req, order, notifyBody } = setup();
  const o = await order();
  const ok = await req("POST", "/api/payuni/return", await notifyBody(okNotify(o)), { origin: null, form: true });
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get("location"), `${SITE}/booking/?pay=ok&order=${o.order_no}`);
  const bad = await req("POST", "/api/payuni/return", { EncryptInfo: "00", HashInfo: "00" }, { origin: null, form: true });
  assert.equal(bad.status, 303);
  assert.equal(bad.headers.get("location"), `${SITE}/booking/`);
  const ld = await order({ brand: "LD" });
  const l = await req("POST", "/api/payuni/return", await notifyBody(okNotify(ld, { Status: "FAIL", TradeStatus: "0" })), { origin: null, form: true });
  assert.equal(l.headers.get("location"), `${SITE}/longdong/booking/?pay=fail&order=${ld.order_no}`);
});

// ---------- 信件 ----------
test("信件：沒設定寄信服務 → 不寄，只在紀錄寫「本來要寄的信」；有寄信器就寄", async () => {
  const noMail = setup({ __mailer: undefined });
  const o = await noMail.order();
  const id = noMail.raw.prepare("SELECT id FROM orders").get().id;
  const e = noMail.events(id).find((x) => x.kind === "email");
  assert.ok(e && e.text.includes("沒有寄出") && e.text.includes("thereef.divingresort@gmail.com") && e.text.includes("【新訂單】"), JSON.stringify(e));
  const withMail = setup();
  await withMail.order();
  assert.equal(withMail.sent.length, 1);
  assert.equal(withMail.sent[0].to, "thereef.divingresort@gmail.com");
  assert.match(withMail.sent[0].subject, /^【新訂單】GI\d{8}-0001/);
  assert.ok(!/1990-01-01|媽/.test(withMail.sent[0].text), "店家通知信不放生日與緊急聯絡人");
  assert.ok(withMail.sent[0].text.includes("體驗潛水"));
});

test("信件：寄信器壞掉不影響下單與付款回寫，只留失敗紀錄", async () => {
  const bad = setup({ __mailer: { name: "broken", async send() { throw new Error("smtp down"); } } });
  const o = await bad.order();
  const id = bad.raw.prepare("SELECT id FROM orders").get().id;
  assert.ok(bad.events(id).some((x) => x.kind === "email" && x.text.includes("寄送失敗")));
  const r = await bad.req("POST", "/api/payuni/notify", await bad.notifyBody(okNotify(o)), { origin: null, form: true });
  assert.equal(r.status, 200);
  assert.equal(bad.raw.prepare("SELECT status FROM orders").get().status, "paid");
});

test("信件模板：付款確認信繁中／英文、內容含訂單編號、項目、合計；店家通知含完整資訊", () => {
  const order = { order_no: "LD20261210-0001", brand: "LD", travel_date: "2026-12-20", pax: 2, contact_name: "Amy", contact_email: "amy@example.com", contact_phone: "0912", total_amount: 5000, lang: "en", note: null };
  const items = [{ item_name: "體驗潛水", quantity: 2, line_total: 5000 }];
  const en = renderMail("paid", order, items);
  assert.equal(en.to, "amy@example.com");
  assert.ok(en.subject.includes("LD20261210-0001") && en.subject.includes("Longdong"));
  assert.ok(en.text.includes("Booking number: LD20261210-0001") && en.text.includes("NT$ 5,000") && en.text.includes("體驗潛水 × 2"));
  const zh = renderMail("paid", { ...order, lang: "zh" }, items);
  assert.ok(zh.subject.includes("預訂成功") && zh.text.includes("訂單編號：LD20261210-0001") && zh.text.includes("龍洞館"));
  const owner = renderMail("new_order", order, items, { NOTIFY_EMAIL: "x@example.com" });
  assert.equal(owner.to, "x@example.com");
  assert.ok(owner.text.includes("Amy／0912／amy@example.com"));
  assert.throws(() => renderMail("nope", order, items));
});

test("預訂成功信：LINE ID 依館別（龍洞館 @494ghtbk、綠島館 @011adpiv、館別不明用綠島館）", () => {
  const base = { order_no: "X20261210-0001", travel_date: "2026-12-20", pax: 2, contact_name: "Amy", contact_email: "amy@example.com", contact_phone: "0912", total_amount: 5000, note: null };
  const items = [{ item_name: "體驗潛水", quantity: 2, line_total: 5000 }];
  const GI = "@011adpiv", LD = "@494ghtbk";
  for (const lang of ["zh", "en"]) {
    const ld = renderMail("paid", { ...base, brand: "LD", lang }, items).text;
    assert.ok(ld.includes(LD) && !ld.includes(GI), "龍洞館信只能有龍洞館 ID：" + lang);
    const gi = renderMail("paid", { ...base, brand: "GI", lang }, items).text;
    assert.ok(gi.includes(GI) && !gi.includes(LD), "綠島館信只能有綠島館 ID：" + lang);
    const unk = renderMail("paid", { ...base, brand: undefined, lang }, items).text;
    assert.ok(unk.includes(GI) && !unk.includes(LD), "館別不明用綠島館：" + lang);
  }
});

test("verifyNotify：HashInfo 大小寫不影響、缺欄位丟錯", async () => {
  const env = { PAYUNI_HASH_KEY: KEY, PAYUNI_HASH_IV: IV };
  const EncryptInfo = await encryptInfo({ a: "1" }, KEY, IV);
  const HashInfo = (await hashInfo(EncryptInfo, KEY, IV)).toLowerCase();
  assert.deepEqual(await verifyNotify(env, { EncryptInfo, HashInfo }), { a: "1" });
  await assert.rejects(verifyNotify(env, { EncryptInfo }));
});
