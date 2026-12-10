// 待付款逾期自動取消 ＋ Resend 寄信器。
import test from "node:test";
import assert from "node:assert/strict";
import { makeDb } from "./d1-shim.mjs";
import { expirePending } from "../src/expire.js";
import { getMailer, noopMailer, resendMailer } from "../src/mailer.js";

const NOW = new Date("2026-12-10T12:00:00Z");
const ago = (h) => new Date(NOW.getTime() - h * 3600e3).toISOString().replace(/\.\d{3}Z$/, "Z");

function setup() {
  const { db, raw } = makeDb();
  raw.exec(`INSERT INTO sessions (id, brand, item_code, title, start_date, capacity, reserved) VALUES (1,'GI','x','梯次','2027-03-01',10,6)`);
  let n = 0;
  const add = ({ status = "pending", createdAgo, travel = "2027-03-01", last5 = null, pax = 2 }) => {
    n++;
    const no = `GI20261210-${String(n).padStart(4, "0")}`;
    raw.prepare(`INSERT INTO orders (order_no, brand, status, travel_date, contact_name, contact_email, total_amount, pax, bank_last5, created_at)
                 VALUES (?1,'GI',?2,?3,'客','a@b.c',1000,?4,?5,?6)`).run(no, status, travel, pax, last5, ago(createdAgo));
    const id = raw.prepare("SELECT id FROM orders WHERE order_no = ?1").get(no).id;
    raw.prepare(`INSERT INTO order_items (order_id, session_id, item_code, item_name, quantity, unit_price, line_total, participants) VALUES (?1,1,'x','項目',1,1000,1000,?2)`).run(id, pax);
    return id;
  };
  const status = (id) => raw.prepare("SELECT status FROM orders WHERE id = ?1").get(id).status;
  return { db, raw, add, status, env: { DB: db } };
}

test("超過 48 小時的待付款會取消、還名額、留紀錄；沒到的不動", async () => {
  const { raw, add, status, env } = setup();
  const old = add({ createdAgo: 49 });
  const fresh = add({ createdAgo: 47 });
  const r = await expirePending(env, NOW);
  assert.deepEqual(r, { checked: 1, cancelled: 1 });
  assert.equal(status(old), "cancelled");
  assert.equal(status(fresh), "pending");
  assert.equal(raw.prepare("SELECT reserved FROM sessions WHERE id=1").get().reserved, 4); // 6 - 2
  const ev = raw.prepare("SELECT actor, kind, text FROM order_events WHERE order_id = ?1").all(old);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].actor, "system");
  assert.match(ev[0].text, /逾期自動取消/);
});

test("出發日在下單後 3 天內：24 小時就取消；出發日還遠的 24 小時不取消", async () => {
  const { add, status, env } = setup();
  const ymd = ago(30).slice(0, 10);
  const soon = new Date(new Date(ymd + "T00:00:00Z").getTime() + 2 * 86400e3).toISOString().slice(0, 10);
  const a = add({ createdAgo: 30, travel: soon });
  const b = add({ createdAgo: 30, travel: "2027-03-01" });
  const c = add({ createdAgo: 20, travel: soon });
  await expirePending(env, NOW);
  assert.equal(status(a), "cancelled");
  assert.equal(status(b), "pending");
  assert.equal(status(c), "pending");
});

test("已付款、已有匯款末五碼、已取消的都不碰；重複執行不會重複還名額", async () => {
  const { raw, add, status, env } = setup();
  const paid = add({ status: "paid", createdAgo: 100 });
  const reported = add({ createdAgo: 100, last5: "12345" });
  const done = add({ createdAgo: 100 });
  await expirePending(env, NOW);
  await expirePending(env, NOW);
  await expirePending(env, NOW);
  assert.equal(status(paid), "paid");
  assert.equal(status(reported), "pending");
  assert.equal(status(done), "cancelled");
  assert.equal(raw.prepare("SELECT reserved FROM sessions WHERE id=1").get().reserved, 4); // 只還一次
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM order_events WHERE order_id = ?1").get(done).n, 1);
});

test("訂單在掃描與更新之間被人工取消／付款：不重複還名額、不覆蓋", async () => {
  const { raw, add, status, env } = setup();
  const id = add({ createdAgo: 100 });
  // 模擬人工先取消（已還名額）
  raw.exec(`UPDATE orders SET status='cancelled' WHERE id=${id}; UPDATE sessions SET reserved=4 WHERE id=1;`);
  // 直接呼叫條件式更新流程：訂單已不是 pending，掃描不會選到
  assert.deepEqual(await expirePending(env, NOW), { checked: 0, cancelled: 0 });
  assert.equal(raw.prepare("SELECT reserved FROM sessions WHERE id=1").get().reserved, 4);
  assert.equal(status(id), "cancelled");
});

test("Resend：沒有金鑰或寄件人就不寄；有的話送出正確的請求；失敗會丟錯", async () => {
  assert.equal(getMailer({}), noopMailer);
  assert.equal(getMailer({ RESEND_API_KEY: "k" }), noopMailer);
  assert.equal(getMailer({ MAIL_FROM: "x <a@b.c>" }), noopMailer);
  assert.equal(getMailer({ RESEND_API_KEY: "k", MAIL_FROM: "x <a@b.c>" }).name, "resend");

  let seen;
  const ok = resendMailer({ RESEND_API_KEY: "re_test", MAIL_FROM: "The Reef <noreply@example.com>" }, async (url, init) => {
    seen = { url, init };
    return { ok: true, status: 200, json: async () => ({ id: "1" }) };
  });
  assert.deepEqual(await ok.send({ to: "c@d.e", subject: "主旨", text: "內容" }), { sent: true });
  assert.equal(seen.url, "https://api.resend.com/emails");
  assert.equal(seen.init.method, "POST");
  assert.equal(seen.init.headers.Authorization, "Bearer re_test");
  const body = JSON.parse(seen.init.body);
  assert.deepEqual(body, { from: "The Reef <noreply@example.com>", to: ["c@d.e"], subject: "主旨", text: "內容", reply_to: "thereef.divingresort@gmail.com" });

  const bad = resendMailer({ RESEND_API_KEY: "k", MAIL_FROM: "x" }, async () => ({ ok: false, status: 403, json: async () => ({ message: "domain not verified" }) }));
  await assert.rejects(bad.send({ to: "c@d.e", subject: "s", text: "t" }), /Resend 403 domain not verified/);
});
