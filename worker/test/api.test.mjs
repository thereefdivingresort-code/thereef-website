import test from "node:test";
import assert from "node:assert/strict";
import prices from "../../src/_data/prices.json" with { type: "json" };
import Pricing from "../../src/assets/js/pricing.js";
import worker from "../src/index.js";
import { resetJwksCache, b64urlEncode } from "../src/auth.js";
import { makeDb } from "./d1-shim.mjs";
import { encryptInfo as pEnc, hashInfo as pHash } from "../src/payuni.js";

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const ORIGIN = "https://api.test";
const enc = new TextEncoder();

// ---- 假的 Google：自己產生金鑰簽 ID token，並攔截抓 JWKS 的請求 ----
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const otherKp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pubJwk = { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
globalThis.fetch = async (u) => {
  if (String(u).includes("googleapis.com/oauth2/v3/certs")) return new Response(JSON.stringify({ keys: [pubJwk] }), { status: 200 });
  throw new Error("unexpected fetch " + u);
};
async function idToken(claims = {}, key = kp.privateKey) {
  const h = b64urlEncode(enc.encode(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" })));
  const p = b64urlEncode(enc.encode(JSON.stringify({
    iss: "https://accounts.google.com", aud: CLIENT_ID, sub: "1", email_verified: true,
    exp: Math.floor(Date.now() / 1000) + 600, ...claims,
  })));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(h + "." + p)));
  return `${h}.${p}.${b64urlEncode(sig)}`;
}

function setup(extraEnv = {}) {
  resetJwksCache();
  const { db, raw } = makeDb();
  const env = { DB: db, GOOGLE_CLIENT_ID: CLIENT_ID, SESSION_SECRET: "test-secret-0123456789", BOOTSTRAP_OWNER_EMAIL: "Owner@Example.com", ...extraEnv };
  async function call(method, path, { body, cookie, headers = {} } = {}) {
    const h = { origin: ORIGIN, "x-requested-with": "thereef-admin", ...headers };
    if (body !== undefined) h["content-type"] = "application/json";
    if (cookie) h.cookie = cookie;
    const res = await worker.fetch(new Request(ORIGIN + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env);
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* CSV 等 */ }
    return { status: res.status, data, text, headers: res.headers };
  }
  async function login(email) {
    const r = await call("POST", "/api/auth/google", { body: { credential: await idToken({ email }) } });
    const c = r.headers.get("set-cookie");
    return { r, cookie: c ? c.split(";")[0] : null };
  }
  return { env, raw, call, login };
}

function insertOrder(raw, { no = "GI20261210-0001", brand = "GI", status = "pending", date = "2026-12-20", amount = 5000, pax = 2, source = "IG-PIN", sessionId = null } = {}) {
  const r = raw.prepare(
    "INSERT INTO orders (order_no, brand, status, travel_date, contact_name, contact_email, total_amount, pax, source) VALUES (?,?,?,?,?,?,?,?,?)"
  ).run(no, brand, status, date, "林○安", "a@example.com", amount, pax, source);
  raw.prepare("INSERT INTO order_items (order_id, session_id, item_code, item_name, quantity, unit_price, line_total, participants) VALUES (?,?,?,?,?,?,?,?)")
    .run(r.lastInsertRowid, sessionId, "dsd", "體驗潛水", pax, amount / pax, amount, pax);
  return Number(r.lastInsertRowid);
}

test("health 與 config", async () => {
  const { call } = setup();
  const h = await call("GET", "/health");
  assert.equal(h.status, 200);
  assert.equal(h.data.db, "ok");
  const c = await call("GET", "/api/config");
  assert.equal(c.data.googleClientId, CLIENT_ID);
  assert.equal(c.data.configured, true);
  const none = setup({ GOOGLE_CLIENT_ID: "" });
  assert.equal((await none.call("GET", "/api/config")).data.configured, false);
});

test("未登入不能用 API", async () => {
  const { call } = setup();
  assert.equal((await call("GET", "/api/orders")).status, 401);
  assert.equal((await call("GET", "/api/members")).status, 401);
  assert.equal((await call("GET", "/api/me", { cookie: "thereef_admin=garbage.garbage" })).status, 401);
});

test("登入：第一位擁有者只能是 BOOTSTRAP_OWNER_EMAIL；其他人被擋", async () => {
  const { call, login, raw } = setup();
  const stranger = await login("stranger@example.com");
  assert.equal(stranger.r.status, 403);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM admin_members").get().n, 0);
  const owner = await login("owner@example.com");
  assert.equal(owner.r.status, 200);
  assert.equal(owner.r.data.member.role, "owner");
  assert.match(owner.r.headers.get("set-cookie"), /HttpOnly; SameSite=Strict; Secure/);
  const me = await call("GET", "/api/me", { cookie: owner.cookie });
  assert.equal(me.data.member.email, "owner@example.com");
  // 名單有人之後，bootstrap 不再自動收人
  const again = await login("another@example.com");
  assert.equal(again.r.status, 403);
});

test("登入：假 token 一律被擋", async () => {
  const { call } = setup();
  const post = async (credential) => (await call("POST", "/api/auth/google", { body: { credential } })).status;
  assert.equal(await post(await idToken({ email: "owner@example.com" }, otherKp.privateKey)), 401, "簽章不對");
  assert.equal(await post(await idToken({ email: "owner@example.com", aud: "someone-else" })), 401, "aud 不對");
  assert.equal(await post(await idToken({ email: "owner@example.com", iss: "https://evil.example" })), 401, "iss 不對");
  assert.equal(await post(await idToken({ email: "owner@example.com", exp: Math.floor(Date.now() / 1000) - 5 })), 401, "已過期");
  assert.equal(await post(await idToken({ email: "owner@example.com", email_verified: false })), 401, "email 未驗證");
  assert.equal(await post("not.a.jwt"), 401);
  assert.equal(await post(undefined), 401);
});

test("改資料的請求缺少同源標頭會被擋", async () => {
  const { call } = setup();
  assert.equal((await call("POST", "/api/auth/logout", { headers: { "x-requested-with": "" } })).status, 403);
  assert.equal((await call("POST", "/api/auth/logout", { headers: { origin: "https://evil.example" } })).status, 403);
});

test("session 被竄改或逾期無效；成員被停用立刻失效", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  const [name, val] = o.cookie.split("=");
  const tampered = `${name}=${val.slice(0, -2)}xx`;
  assert.equal((await call("GET", "/api/me", { cookie: tampered })).status, 401);
  raw.prepare("UPDATE admin_members SET is_active = 0").run();
  assert.equal((await call("GET", "/api/me", { cookie: o.cookie })).status, 401);
});

test("成員與權限：加入、重複、防鎖死、角色權限、館別限制", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  const add = (b) => call("POST", "/api/members", { body: b, cookie: o.cookie });
  assert.equal((await add({ email: "mgr@example.com", role: "manager", brand_scope: "GI" })).status, 201);
  assert.equal((await add({ email: "MGR@example.com", role: "manager" })).status, 409, "大小寫視為同一個");
  assert.equal((await add({ email: "bad", role: "manager" })).status, 400);
  assert.equal((await add({ email: "x@example.com", role: "root" })).status, 400);
  assert.equal((await add({ email: "ctr@example.com", role: "counter" })).status, 201);
  assert.equal((await add({ email: "view@example.com", role: "viewer" })).status, 201);
  const list = await call("GET", "/api/members", { cookie: o.cookie });
  assert.equal(list.data.members.length, 4);
  assert.ok(list.data.roles.find((r) => r.code === "counter"));

  const ownerId = raw.prepare("SELECT id FROM admin_members WHERE role='owner'").get().id;
  assert.equal((await call("PATCH", `/api/members/${ownerId}`, { body: { role: "manager" }, cookie: o.cookie })).status, 409, "不能降自己");
  assert.equal((await call("PATCH", `/api/members/${ownerId}`, { body: { is_active: false }, cookie: o.cookie })).status, 409, "不能停用自己");

  const mgr = await login("mgr@example.com");
  assert.equal((await call("GET", "/api/members", { cookie: mgr.cookie })).status, 403, "館長不能管成員");
  const ctr = await login("ctr@example.com");
  const view = await login("view@example.com");

  const gi = insertOrder(raw, { no: "GI20261210-0001", brand: "GI" });
  const ld = insertOrder(raw, { no: "LD20261210-0001", brand: "LD" });
  assert.equal((await call("POST", `/api/orders/${gi}/status`, { body: { status: "paid" }, cookie: view.cookie })).status, 403, "檢視者不能改");
  assert.equal((await call("POST", `/api/orders/${gi}/status`, { body: { status: "paid" }, cookie: ctr.cookie })).status, 200, "櫃台可以確認收款");
  assert.equal((await call("GET", "/api/orders.csv", { cookie: ctr.cookie })).status, 403, "櫃台不能匯出報表");
  assert.equal((await call("PUT", "/api/sessions/capacity", { body: { changes: [{ id: 1, capacity: 3 }], confirm: true }, cookie: ctr.cookie })).status, 403, "櫃台不能改名額");

  const lst = await call("GET", "/api/orders", { cookie: mgr.cookie });
  assert.deepEqual(lst.data.orders.map((x) => x.brand), ["GI"], "限定綠島館的館長只看得到 GI");
  assert.equal((await call("GET", `/api/orders/${ld}`, { cookie: mgr.cookie })).status, 403);
  assert.equal((await call("GET", "/api/orders?brand=LD", { cookie: mgr.cookie })).status, 403);

  // 停用成員立刻不能用
  const mid = raw.prepare("SELECT id FROM admin_members WHERE email='view@example.com'").get().id;
  assert.equal((await call("PATCH", `/api/members/${mid}`, { body: { is_active: false }, cookie: o.cookie })).status, 200);
  assert.equal((await call("GET", "/api/orders", { cookie: view.cookie })).status, 401);
});

test("至少保留一位擁有者", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  await call("POST", "/api/members", { body: { email: "o2@example.com", role: "owner" }, cookie: o.cookie });
  const o2 = await login("o2@example.com");
  const ownerId = raw.prepare("SELECT id FROM admin_members WHERE email='owner@example.com'").get().id;
  assert.equal((await call("PATCH", `/api/members/${ownerId}`, { body: { is_active: false }, cookie: o2.cookie })).status, 200);
  const o2id = raw.prepare("SELECT id FROM admin_members WHERE email='o2@example.com'").get().id;
  // o2 是最後一位擁有者，自己也不能降（self 規則先擋）；另一個人也沒有權限動
  assert.equal((await call("PATCH", `/api/members/${o2id}`, { body: { role: "manager" }, cookie: o2.cookie })).status, 409);
});

test("訂單：列表、明細、改狀態、取消釋放名額、終態不能再改", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  raw.prepare("INSERT INTO sessions (brand, item_code, title, start_date, capacity, reserved) VALUES ('GI','dsd','體驗潛水','2026-12-20',8,2)").run();
  const id = insertOrder(raw, { sessionId: 1, pax: 2 });
  const list = await call("GET", "/api/orders", { cookie: o.cookie });
  assert.equal(list.data.orders.length, 1);
  assert.equal(list.data.orders[0].items, "體驗潛水");
  const bad = await call("POST", `/api/orders/${id}/status`, { body: { status: "weird" }, cookie: o.cookie });
  assert.equal(bad.status, 400);
  assert.equal((await call("POST", `/api/orders/${id}/status`, { body: { status: "paid", bank_last5: "12a45" }, cookie: o.cookie })).status, 400);
  const paid = await call("POST", `/api/orders/${id}/status`, { body: { status: "paid", bank_last5: "12345", payment_method: "transfer", note: "對帳完成" }, cookie: o.cookie });
  assert.equal(paid.status, 200);
  const d = await call("GET", `/api/orders/${id}`, { cookie: o.cookie });
  assert.equal(d.data.order.status, "paid");
  assert.equal(d.data.order.bank_last5, "12345");
  assert.ok(d.data.order.paid_at);
  assert.match(d.data.events.at(-1).text, /待付款 → 已付款：對帳完成/);
  assert.equal(d.data.events.at(-1).actor, "owner@example.com");
  assert.equal(raw.prepare("SELECT reserved FROM sessions WHERE id=1").get().reserved, 2, "付款不動名額");

  await call("POST", `/api/orders/${id}/note`, { body: { text: "客人要晚一小時到" }, cookie: o.cookie });
  const cancelled = await call("POST", `/api/orders/${id}/status`, { body: { status: "cancelled" }, cookie: o.cookie });
  assert.equal(cancelled.status, 200);
  assert.equal(raw.prepare("SELECT reserved FROM sessions WHERE id=1").get().reserved, 0, "取消後名額還回去");
  assert.equal((await call("POST", `/api/orders/${id}/status`, { body: { status: "paid" }, cookie: o.cookie })).status, 409, "已取消不能再改");
  assert.equal((await call("GET", "/api/orders/9999", { cookie: o.cookie })).status, 404);
});

test("CSV 匯出：欄位引號與公式字元防護", async () => {
  const { call, login, raw, env } = setup();
  const o = await login("owner@example.com");
  raw.prepare("INSERT INTO orders (order_no, brand, contact_name, contact_email, total_amount) VALUES ('GI20261210-0009','GI','=HYPERLINK(\"x\")','a@example.com',100)").run();
  const r = await call("GET", "/api/orders.csv", { cookie: o.cookie });
  assert.equal(r.status, 200);
  const res2 = await worker.fetch(new Request(ORIGIN + "/api/orders.csv", { headers: { cookie: o.cookie } }), env);
  const bytes = new Uint8Array(await res2.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], "開頭有 UTF-8 BOM，Excel 才不會亂碼");
  assert.ok(r.text.includes('"\'=HYPERLINK(""x"")"'));
  assert.ok(r.text.includes("GI20261210-0009"));
});

test("名額／梯次：建立、重複、統一儲存要二次確認、不得低於已訂", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  const create = (b) => call("POST", "/api/sessions", { body: b, cookie: o.cookie });
  const base = { brand: "GI", item_code: "dsd", title: "體驗潛水", start_date: "2026-12-20", start_time: "08:30", capacity: 8 };
  const a = await create(base);
  assert.equal(a.status, 201);
  assert.equal((await create(base)).status, 409);
  assert.equal((await create({ ...base, start_date: "2026-02-31" })).status, 400);
  assert.equal((await create({ ...base, capacity: -1 })).status, 400);
  assert.equal((await create({ ...base, brand: "TR" })).status, 400);
  const b = await create({ ...base, brand: "LD", item_code: "fun-shore", title: "岸潛", start_date: "2026-12-21" });
  raw.prepare("UPDATE sessions SET reserved = 5 WHERE id = ?").run(a.data.id);

  const save = (changes, confirm = true) => call("PUT", "/api/sessions/capacity", { body: { changes, confirm }, cookie: o.cookie });
  assert.equal((await save([{ id: a.data.id, capacity: 10 }], false)).status, 400, "沒確認不能存");
  const below = await save([{ id: b.data.id, capacity: 9 }, { id: a.data.id, capacity: 4 }]);
  assert.equal(below.status, 409);
  assert.equal(raw.prepare("SELECT capacity FROM sessions WHERE id=?").get(b.data.id).capacity, 8, "整批都沒改");
  assert.equal((await save([{ id: a.data.id, capacity: 1.5 }])).status, 400);
  const ok = await save([{ id: a.data.id, capacity: 12 }, { id: b.data.id, capacity: 6 }]);
  assert.equal(ok.status, 200);
  assert.equal(raw.prepare("SELECT capacity FROM sessions WHERE id=?").get(a.data.id).capacity, 12);

  const list = await call("GET", "/api/sessions?from=2026-12-01", { cookie: o.cookie });
  assert.equal(list.data.sessions.length, 2);
  assert.equal((await call("POST", `/api/sessions/${a.data.id}/open`, { body: { is_open: false }, cookie: o.cookie })).status, 200);
  assert.equal(raw.prepare("SELECT is_open FROM sessions WHERE id=?").get(a.data.id).is_open, 0);
});

test("總覽 KPI：館別篩選、金額只給有報表權限的人", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  await call("POST", "/api/members", { body: { email: "ctr@example.com", role: "counter" }, cookie: o.cookie });
  const ctr = await login("ctr@example.com");
  insertOrder(raw, { no: "GI20261210-0001", brand: "GI", amount: 30000, status: "pending", source: "IG-PIN" });
  insertOrder(raw, { no: "LD20261210-0001", brand: "LD", amount: 7500, status: "paid", source: "LINE", pax: 3 });
  insertOrder(raw, { no: "GI20261210-0002", brand: "GI", amount: 999, status: "cancelled" });
  const all = (await call("GET", "/api/dashboard", { cookie: o.cookie })).data;
  assert.equal(all.monthCount, 2);
  assert.equal(all.monthAmount, 37500);
  assert.equal(all.waiting, 1);
  assert.equal(all.latest.length, 3);
  const gi = (await call("GET", "/api/dashboard?brand=GI", { cookie: o.cookie })).data;
  assert.equal(gi.monthAmount, 30000);
  const c = (await call("GET", "/api/dashboard", { cookie: ctr.cookie })).data;
  assert.equal(c.monthAmount, null, "櫃台看不到金額總計");
  assert.equal(c.monthCount, 2);
});

test("價格：清單（可看不可改的人看得到、改不了）", async () => {
  const { call, login } = setup();
  const o = await login("owner@example.com");
  await call("POST", "/api/members", { body: { email: "ctr@example.com", role: "counter" }, cookie: o.cookie });
  const p = await call("GET", "/api/prices", { cookie: o.cookie });
  assert.equal(p.status, 200);
  assert.ok(p.data.groups.length > 3);
  assert.equal(p.data.editable, true);
  assert.equal(p.data.draft, null);
  const c = await login("ctr@example.com");
  const pc = await call("GET", "/api/prices", { cookie: c.cookie });
  assert.equal(pc.status, 200);
  assert.equal(pc.data.editable, false);
  assert.equal((await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: 2600 } }, confirm: true }, cookie: c.cookie })).status, 403);
  assert.equal((await call("POST", "/api/prices/publish", { body: { confirm: true }, cookie: c.cookie })).status, 403);
});

test("價格編輯：草稿 → 試算檢查 → 發布；沒檢查或改過就不能發布；公開端點給網站同步用", async () => {
  const { call, login, raw } = setup();
  const o = await login("owner@example.com");
  const c = o.cookie;
  const dsd = (g) => g.groups.flatMap((x) => x.items).find((i) => i.id === "dsd");
  const before = dsd((await call("GET", "/api/prices", { cookie: c })).data);
  // 用目前價目表的數字加減，這樣之後價格真的調過、網站同步新價格，這個測試也不會壞
  const B = Pricing.index(prices);
  const dsd0 = B.dsd.price, fs0 = B["fun-shore"].tiers.slice(), ow0 = B.ow.price;
  assert.equal(before.price, dsd0);
  assert.deepEqual((await call("GET", "/api/public/prices-published")).data, { version: null });

  // 儲存草稿：沒帶 confirm 不行；錯誤的價格整份擋下
  assert.equal((await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: dsd0 + 100 } } }, cookie: c })).status, 400);
  assert.equal((await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: dsd0 + 0.5 } }, confirm: true }, cookie: c })).status, 400);
  assert.equal((await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: 0 } }, confirm: true }, cookie: c })).status, 400);
  assert.equal((await call("PUT", "/api/prices/draft", { body: { items: { nope: { price: 100 } }, confirm: true }, cookie: c })).status, 400);
  assert.equal((await call("PUT", "/api/prices/draft", { body: { items: { "fun-shore": { tiers: [fs0[1] - 1, ...fs0.slice(1)] } }, confirm: true }, cookie: c })).status, 400);
  assert.equal((await call("GET", "/api/prices", { cookie: c })).data.draft, null);

  // 沒有草稿時不能檢查、不能發布
  assert.equal((await call("POST", "/api/prices/check", { cookie: c })).status, 404);
  assert.equal((await call("POST", "/api/prices/publish", { body: { confirm: true }, cookie: c })).status, 404);

  const save = await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: dsd0 + 100 }, "fun-shore": { tiers: [fs0[0] + 50, ...fs0.slice(1)] }, ow: { price: ow0 } }, confirm: true }, cookie: c });
  assert.equal(save.status, 200);
  assert.equal(save.data.count, 2, "沒改的 ow 不算");
  let g = (await call("GET", "/api/prices", { cookie: c })).data;
  assert.equal(g.draft.changes.length, 2);
  assert.equal(g.draft.checked, false);
  assert.equal(dsd(g).price, dsd0, "草稿不影響目前價格");

  // 還沒檢查就發布 → 擋
  const early = await call("POST", "/api/prices/publish", { body: { confirm: true }, cookie: c });
  assert.equal(early.status, 409);
  assert.equal(early.data.error, "not_checked");

  // 試算檢查
  const chk = await call("POST", "/api/prices/check", { cookie: c });
  assert.equal(chk.status, 200);
  assert.equal(chk.data.ok, true);
  assert.ok(chk.data.affected.some((a) => a.no === "1" && a.old === Pricing.calc(B["fun-shore"], 1, 1) && a.now === fs0[0] + 50));
  assert.equal((await call("GET", "/api/prices", { cookie: c })).data.draft.checked, true);

  // 檢查後又改草稿 → 檢查失效
  await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: dsd0 + 200 }, "fun-shore": { tiers: [fs0[0] + 50, ...fs0.slice(1)] } }, confirm: true }, cookie: c });
  assert.equal((await call("GET", "/api/prices", { cookie: c })).data.draft.checked, false);
  assert.equal((await call("POST", "/api/prices/publish", { body: { confirm: true }, cookie: c })).status, 409);
  await call("POST", "/api/prices/check", { cookie: c });
  // 沒帶 confirm 不能發布
  assert.equal((await call("POST", "/api/prices/publish", { body: {}, cookie: c })).status, 400);

  const pub = await call("POST", "/api/prices/publish", { body: { confirm: true, note: "測試調價" }, cookie: c });
  assert.equal(pub.status, 200);
  g = (await call("GET", "/api/prices", { cookie: c })).data;
  assert.equal(g.draft, null);
  assert.equal(dsd(g).price, dsd0 + 200);
  const fs = g.groups.flatMap((x) => x.items).find((i) => i.id === "fun-shore");
  assert.equal(fs.tiers[0], fs0[0] + 50);
  assert.equal(fs.price, fs0[0] + 50);
  assert.ok(fs.tierNote.startsWith(`1 人 ${(fs0[0] + 50).toLocaleString("en-US")}／2 人 `) && fs.tierNote.endsWith("（每人）"));
  assert.equal(g.published.id, 1);
  assert.equal(g.published.synced, false, "網站還沒同步（打包的 prices.json 還是舊的）");
  assert.equal(g.history[0].changes.length, 2);
  assert.equal(g.history[0].note, "測試調價");

  // 公開端點：完整價格（所有項目），給 Actions 同步
  const pubd = (await call("GET", "/api/public/prices-published")).data;
  assert.equal(pubd.version, 1);
  assert.equal(pubd.items.dsd.price, dsd0 + 200);
  assert.deepEqual(pubd.items["fun-shore"].tiers, [fs0[0] + 50, ...fs0.slice(1)]);
  assert.ok(Object.keys(pubd.items).length > 40);

  // 第二輪改價以第一輪為基準；放棄草稿
  await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: dsd0 + 200 } }, confirm: true }, cookie: c });
  assert.equal((await call("GET", "/api/prices", { cookie: c })).data.draft, null, "跟目前一樣＝沒有修改");
  await call("PUT", "/api/prices/draft", { body: { items: { dsd: { price: dsd0 + 300 } }, confirm: true }, cookie: c });
  assert.equal((await call("DELETE", "/api/prices/draft", { cookie: c })).status, 200);
  assert.equal((await call("GET", "/api/prices", { cookie: c })).data.draft, null);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM price_versions").get().n, 1);
});

// ---------- S3：公開名額端點 ----------
const GH = "https://thereefdivingresort-code.github.io";
function addSession(raw, { brand = "GI", item = "dsd", date = "2026-12-20", time = null, cap = 6, reserved = 0, open = 1 } = {}) {
  const r = raw.prepare("INSERT INTO sessions (brand, item_code, title, start_date, start_time, capacity, reserved, is_open) VALUES (?,?,?,?,?,?,?,?)")
    .run(brand, item, "測試梯次", date, time, cap, reserved, open);
  return Number(r.lastInsertRowid);
}

test("公開名額：不用登入，只回必要欄位，剩餘＝額度－已訂", async () => {
  const { call, raw } = setup();
  addSession(raw, { item: "dsd", date: "2026-12-20", time: "09:00", cap: 6, reserved: 4 });
  addSession(raw, { item: "ow", date: "2026-12-21", cap: 2, reserved: 2 });
  addSession(raw, { item: "dsd", date: "2026-12-22", cap: 6, reserved: 0, open: 0 });
  addSession(raw, { brand: "LD", item: "dsd", date: "2026-12-20", cap: 3 });
  insertOrder(raw); // 訂單資料不能出現在公開回應
  const r = await call("GET", "/api/public/availability?brand=GI&from=2026-12-01&to=2026-12-31", { headers: { origin: GH } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.sessions, [
    { item_code: "dsd", start_date: "2026-12-20", start_time: "09:00", remaining: 2, is_open: true },
    { item_code: "ow", start_date: "2026-12-21", start_time: null, remaining: 0, is_open: true },
    { item_code: "dsd", start_date: "2026-12-22", start_time: null, remaining: 6, is_open: false },
  ]);
  assert.equal(r.headers.get("access-control-allow-origin"), GH);
  assert.match(r.headers.get("cache-control"), /max-age=10/);
  assert.doesNotMatch(r.text, /a@example\.com|林○安|GI20261210/);
  const ld = await call("GET", "/api/public/availability?brand=LD&from=2026-12-01&to=2026-12-31");
  assert.equal(ld.data.sessions.length, 1);
  assert.equal(ld.data.sessions[0].remaining, 3);
});

test("公開名額：CORS 只放行指定網站；壞參數回 400；預檢請求可用", async () => {
  const { call } = setup();
  const ok = await call("GET", "/api/public/availability?brand=GI", { headers: { origin: "https://divegreenisland.com" } });
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://divegreenisland.com");
  const bad = await call("GET", "/api/public/availability?brand=GI", { headers: { origin: "https://evil.example" } });
  assert.equal(bad.status, 200);
  assert.equal(bad.headers.get("access-control-allow-origin"), null);
  assert.equal((await call("GET", "/api/public/availability?brand=XX")).status, 400);
  assert.equal((await call("GET", "/api/public/availability")).status, 400);
  assert.equal((await call("GET", "/api/public/availability?brand=GI&from=2026-13-40")).status, 400);
  assert.equal((await call("GET", "/api/public/availability?brand=GI&from=2026-12-10&to=2025-01-01")).status, 400);
  assert.equal((await call("GET", "/api/public/availability?brand=GI&from=2026-01-01&to=2028-01-01")).status, 400);
  const pre = await call("OPTIONS", "/api/public/availability", { headers: { origin: GH } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), GH);
  const pre2 = await call("OPTIONS", "/api/public/availability", { headers: { origin: "https://evil.example" } });
  assert.equal(pre2.headers.get("access-control-allow-origin"), null);
  assert.equal((await call("GET", "/api/public/nothing")).status, 404);
});

// ---------- S6：端到端（下單 → 佔名額 → 付款通知 → 已付款 → 後台改狀態 → 取消還名額） ----------
test("端到端：建梯次→查名額→下單佔位→額滿擋下→付款通知→已付款→後台改期→取消還名額→再訂得到", async () => {
  const KEY = "k".repeat(32), IV = "i".repeat(16), MER = "E2EMER";
  const sent = [];
  const { env, call, login, raw } = setup({ ORDERS_OPEN: "true", PAYUNI_MERCHANT_ID: MER, PAYUNI_HASH_KEY: KEY, PAYUNI_HASH_IV: IV, __mailer: { async send(m) { sent.push(m); return { sent: true }; } } });
  const site = { origin: "https://divegreenisland.com" };
  const day = new Date(Date.now() + 20 * 86400000 + 8 * 3600000).toISOString().slice(0, 10);
  const owner = (await login("owner@example.com")).cookie;

  // 後台建梯次：體驗潛水 4 位
  const mk = await call("POST", "/api/sessions", { cookie: owner, body: { brand: "GI", item_code: "dsd", title: "體驗潛水", start_date: day, start_time: "09:00", capacity: 4 } });
  assert.equal(mk.status, 201, mk.text);
  const av = async () => (await call("GET", `/api/public/availability?brand=GI&from=${day}&to=${day}`, { headers: site })).data.sessions[0];
  assert.equal((await av()).remaining, 4);

  let ip = 0;
  const place = (n) => call("POST", "/api/public/orders", { headers: { ...site, "cf-connecting-ip": "10.9.9." + (++ip) }, body: {
    brand: "GI", date: day, lang: "zh", website: "", lines: [{ id: "dsd", a: 0, b: n }], participants: [],
    contact: { name: "王小明", phone: "0912-345-678", email: "guest@example.com", birthday: "1990-01-01", emergencyName: "媽", emergencyPhone: "0922-333-444" } } });

  // 下單 3 位 → 剩 1；再訂 2 位 → 額滿擋下、名額不變
  const o1 = await place(3);
  assert.equal(o1.status, 201, o1.text);
  const dsdPrice = Pricing.index(prices).dsd.price; // 用目前價目表，後台改價後測試不會壞
  assert.equal(o1.data.total, dsdPrice * 3);
  assert.equal((await av()).remaining, 1);
  assert.equal((await place(2)).status, 409);
  assert.equal((await av()).remaining, 1);

  // 後台看得到這筆待付款訂單
  const list = await call("GET", "/api/orders", { cookie: owner });
  assert.equal(list.data.orders.length, 1);
  assert.equal(list.data.orders[0].status, "pending");
  const id = list.data.orders[0].id;

  // 付款通知（PAYUNi → Worker）→ 已付款＋寄確認信
  sent.length = 0;
  const info = await pEnc({ Status: "SUCCESS", MerID: MER, MerTradeNo: o1.data.order_no.replace("-", ""), TradeNo: "PU-E2E-1", TradeAmt: dsdPrice * 3, TradeStatus: "1" }, KEY, IV);
  const nres = await worker.fetch(new Request(ORIGIN + "/api/payuni/notify", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ Status: "SUCCESS", MerID: MER, EncryptInfo: info, HashInfo: await pHash(info, KEY, IV) }).toString() }), env);
  assert.equal(nres.status, 200);
  let detail = (await call("GET", `/api/orders/${id}`, { cookie: owner })).data;
  assert.equal(detail.order.status, "paid");
  assert.ok(detail.order.paid_at);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "guest@example.com");
  assert.ok(detail.events.some((e) => e.kind === "payment" && e.text.includes("已付款")));

  // 後台改狀態：改期申請 → 取消；取消後名額還回、不能再改
  assert.equal((await call("POST", `/api/orders/${id}/status`, { cookie: owner, body: { status: "reschedule", note: "客人要改期" } })).status, 200);
  assert.equal((await av()).remaining, 1, "改期申請不還名額");
  assert.equal((await call("POST", `/api/orders/${id}/status`, { cookie: owner, body: { status: "cancelled", note: "取消" } })).status, 200);
  assert.equal((await av()).remaining, 4, "取消後 3 位名額還回");
  assert.equal(raw.prepare("SELECT reserved FROM sessions").get().reserved, 0);
  assert.equal((await call("POST", `/api/orders/${id}/status`, { cookie: owner, body: { status: "paid" } })).status, 409);
  detail = (await call("GET", `/api/orders/${id}`, { cookie: owner })).data;
  assert.deepEqual(detail.events.map((e) => e.kind), ["created", "email", "payment", "email", "status", "status"]);

  // 名額還回後，別人又訂得到
  const o3 = await place(4);
  assert.equal(o3.status, 201, o3.text);
  assert.equal((await av()).remaining, 0);
  assert.equal(o3.data.order_no.endsWith("-0002"), true);
});

test("寄測試信：只有擁有者；只寄到店家信箱；缺設定或寄失敗會說原因，不影響別的", async () => {
  // 1) 沒設定寄信服務：回「還不能寄」並列出缺什麼
  const none = setup();
  const o0 = await none.login("owner@example.com");
  const r0 = await none.call("POST", "/api/mail/test", { cookie: o0.cookie });
  assert.equal(r0.status, 200);
  assert.equal(r0.data.ok, false);
  assert.match(r0.data.message, /RESEND_API_KEY/);
  assert.match(r0.data.message, /MAIL_FROM/);

  // 2) 有寄信器：成功寄到店家信箱（不能指定收件人）
  const sent = [];
  const { env, call, login } = setup({ NOTIFY_EMAIL: "shop@example.com", __mailer: { name: "fake", async send(m) { sent.push(m); return { sent: true }; } } });
  const o = await login("owner@example.com");
  const ok = await call("POST", "/api/mail/test", { body: { to: "evil@example.com" }, cookie: o.cookie });
  assert.equal(ok.status, 200);
  assert.deepEqual([ok.data.ok, ok.data.sent, ok.data.to], [true, true, "shop@example.com"]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "shop@example.com", "收件人固定是店家信箱，不吃請求內容");
  assert.match(sent[0].subject, /寄信測試/);

  // 3) 館長、未登入都不行
  await call("POST", "/api/members", { body: { email: "mgr@example.com", role: "manager" }, cookie: o.cookie });
  const mgr = await login("mgr@example.com");
  assert.equal((await call("POST", "/api/mail/test", { cookie: mgr.cookie })).status, 403);
  assert.equal((await call("POST", "/api/mail/test")).status, 401);
  assert.equal(sent.length, 1, "沒權限的人不會觸發寄信");

  // 4) 寄信服務報錯：把原因帶回畫面，不丟 500
  env.__mailer = { name: "broken", async send() { throw new Error("Resend 403 domain not verified"); } };
  const bad = await call("POST", "/api/mail/test", { cookie: o.cookie });
  assert.equal(bad.status, 200);
  assert.equal(bad.data.ok, false);
  assert.match(bad.data.message, /寄送失敗：Resend 403/);
});
