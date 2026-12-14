// 公開下單：POST /api/public/orders（不需登入；來源檢查、honeypot、速率限制、欄位白名單、伺服器重算總價、原子佔名額）。
// 價格唯一來源：src/_data/prices.json＋src/assets/js/pricing.js（跟網站、npm test 同一份）；絕不信任前端送來的金額。
import prices from "../../../src/_data/prices.json" with { type: "json" };
import Pricing from "../../../src/assets/js/pricing.js";
import { HttpError, json, readJson, taipei } from "../http.js";
import { BRANDS } from "../perms.js";
import { corsHeaders, originAllowed } from "./public.js";
import { sendOrderMail } from "../mailer.js";
import { holdUntil } from "../expire.js";

const ITEMS = Pricing.index(prices);
// 龍洞館可訂的項目（ld-booking.js）：體驗潛水、Fun Dive、PADI 課程、進修、裝備租借
const LD_ITEMS = new Set([
  "dsd", "fun-shore", "fun-boat", "ow", "aow", "ow-aow", "reactive", "ean", "efr", "rescue", "dm",
  "gear-light", "gear-heavy-half", "gear-heavy-full", "gear-full-half", "gear-full-full", "gear-computer-half", "gear-computer-full",
]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@<>"',;:()\[\]\\]+@[^\s@<>"',;:()\[\]\\]+\.[^\s@<>"',;:()\[\]\\]{2,}$/;
const PHONE_RE = /^[0-9+\-() #]{6,30}$/;
const SOURCE_RE = /^[A-Za-z0-9_-]{1,30}$/;
const METHODS = ["transfer", "paypal", "payuni"];
const LIMITS = { perIp: 8, global: 300, windowSec: 600 };

function realDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function addDays(ymd, n) {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// 去掉控制字元與前後空白；非字串當空字串
function str(v, max) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function bad(code, message) { return new HttpError(400, code, message); }

export async function ipKey(request) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("thereef-rl|" + ip));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function hit(env, key, bucket) {
  const r = await env.DB.prepare(
    `INSERT INTO rate_limits (key, bucket, hits) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET hits = CASE WHEN bucket = ?2 THEN hits + 1 ELSE 1 END, bucket = ?2
     RETURNING hits`
  ).bind(key, bucket).first();
  return r ? r.hits : 1;
}

// 把前端送來的 lines 整理成可信的項目：只收白名單內的 id、整數、合理範圍；金額全部由伺服器算
export function priceLines(brand, rawLines) {
  if (!Array.isArray(rawLines) || !rawLines.length) throw bad("no_items", "請至少選一個項目");
  if (rawLines.length > 40) throw bad("too_many_items", "項目太多");
  const out = [];
  for (const L of rawLines) {
    if (!L || typeof L !== "object") throw bad("bad_item", "項目格式不正確");
    const id = typeof L.id === "string" ? L.id : "";
    const item = ITEMS[id];
    if (!item) throw bad("unknown_item", "有不認得的項目");
    if (brand === "LD" && !LD_ITEMS.has(id)) throw bad("item_not_for_brand", "這個項目龍洞館不提供");
    const a = L.a == null ? 0 : L.a, b = L.b == null ? 0 : L.b;
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a > 30 || b > 200) throw bad("bad_quantity", "數量不正確");
    const lineTotal = Pricing.calc(item, a, b);
    if (!(lineTotal > 0)) continue; // 數量是 0 的列直接略過（等於沒選）
    const people = Pricing.people(item, a, b);
    const quantity = item.method === "tier" ? a * b : item.method === "pair" ? a * 2 + b : b;
    const unit = item.method === "tier" ? Pricing.unitFor(item, a) : item.price;
    out.push({ id, name: item.name, a, b, quantity, unitPrice: unit, lineTotal, people });
  }
  if (!out.length) throw bad("no_items", "請至少選一個項目，數量要大於 0");
  return out;
}

function parseContact(b) {
  const c = b.contact && typeof b.contact === "object" ? b.contact : {};
  const name = str(c.name, 60), phone = str(c.phone, 30), email = str(c.email, 120).toLowerCase();
  const emergencyName = str(c.emergencyName, 60), emergencyPhone = str(c.emergencyPhone, 30);
  const birthday = str(c.birthday, 10), lineId = str(c.lineId, 40);
  if (!name) throw bad("bad_name", "請填聯絡人姓名");
  if (!PHONE_RE.test(phone)) throw bad("bad_phone", "手機格式不正確");
  if (!EMAIL_RE.test(email)) throw bad("bad_email", "Email 格式不正確");
  if (!realDate(birthday) || birthday > taipei().ymd) throw bad("bad_birthday", "出生年月日不正確");
  if (!emergencyName) throw bad("bad_emergency", "請填緊急聯絡人");
  if (!PHONE_RE.test(emergencyPhone)) throw bad("bad_emergency_phone", "緊急聯絡人電話格式不正確");
  return { name, phone, email, birthday, emergencyName, emergencyPhone, lineId };
}
function parseOthers(b) {
  const arr = Array.isArray(b.participants) ? b.participants : [];
  if (arr.length > 29) throw bad("too_many_people", "參加者人數太多");
  return arr.map((p) => {
    const name = str(p && p.name, 60), birthday = str(p && p.birthday, 10);
    if (!name) throw bad("bad_participant", "每位參加者都要填姓名");
    if (!realDate(birthday) || birthday > taipei().ymd) throw bad("bad_participant", "參加者的出生年月日不正確");
    return { name, birthday };
  });
}

// 訂單編號 SQL：館別＋台灣日期＋「-」＋四位流水號（取自同一個 batch 裡剛更新的 order_counters）
async function sha256Hex(text) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const ORDER_NO_SQL = "(SELECT ?1 || ?2 || '-' || printf('%04d', last_seq) FROM order_counters WHERE brand = ?1 AND day = ?2)";

export { sha256Hex };
export const MAX_PENDING = 2;
export async function createOrder({ request, env }) {
  const cors = corsHeaders(request, env, "GET, POST, OPTIONS");
  if (String(env.ORDERS_OPEN).toLowerCase() !== "true") throw new HttpError(503, "orders_closed", "線上下單尚未開放");
  if (!originAllowed(request, env)) throw new HttpError(403, "bad_origin", "來源不允許");
  const ct = request.headers.get("content-type") || "";
  if (!ct.toLowerCase().startsWith("application/json")) throw new HttpError(415, "bad_type", "格式不支援");

  const now = Date.now();
  const bucket = Math.floor(now / 1000 / LIMITS.windowSec);
  if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM rate_limits WHERE bucket < ?1").bind(bucket - 1).run();
  const [mine, all] = [await hit(env, "ip:" + (await ipKey(request)), bucket), await hit(env, "all", bucket)];
  if (mine > LIMITS.perIp || all > LIMITS.global) throw new HttpError(429, "rate_limited", "送出太頻繁，請稍後再試，或加 LINE 預訂");

  const body = await readJson(request, 32 * 1024);
  // honeypot：真人看不到這個欄位；有填就當機器人，假裝成功但什麼都不建
  if (typeof body.website === "string" ? body.website.trim() !== "" : body.website != null && body.website !== false) {
    return json({ ok: true, order_no: null }, 200, cors);
  }

  const brand = body.brand;
  if (!BRANDS.includes(brand)) throw bad("bad_brand", "館別不正確");
  const date = body.date;
  const today = taipei().ymd;
  if (!realDate(date) || date < today || date > addDays(today, 730)) throw bad("bad_date", "出發日期不正確");
  const lang = body.lang === "en" ? "en" : "zh";
  const contact = parseContact(body);
  const others = parseOthers(body);
  const note = str(body.note, 500);
  const source = body.source == null || body.source === "" ? null : (SOURCE_RE.test(String(body.source)) ? String(body.source) : null);
  const method = METHODS.includes(body.payment_method) ? body.payment_method : null;

  const lines = priceLines(brand, body.lines);
  const total = lines.reduce((s, l) => s + l.lineTotal, 0);
  const pax = Math.max(1, ...lines.map((l) => l.people));

  // 防假訂單占名額（Ambre 12/15）：同一支電話（比對末 9 碼）或同一個 Email，同時最多 MAX_PENDING 筆待付款（兩館合計）
  const phone9 = String(contact.phone || "").replace(/\D/g, "").slice(-9);
  const pending = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM orders WHERE status = 'pending' AND (lower(contact_email) = lower(?1)
       OR (length(?2) = 9 AND substr(replace(replace(replace(replace(replace(contact_phone, '-', ''), ' ', ''), '+', ''), '(', ''), ')', ''), -9) = ?2))`
  ).bind(contact.email, phone9).first();
  if (pending && pending.n >= MAX_PENDING) {
    throw new HttpError(409, "too_many_pending", `你已經有 ${MAX_PENDING} 筆還沒付款的訂單。請先完成付款，或等未付款的訂單逾時自動取消後再下新訂單`);
  }

  // 需要佔名額的項目：同一項目的人數加總；當天有這個項目的梯次才佔（沒有梯次＝不管名額，同預訂頁的規則）
  const need = new Map();
  for (const l of lines) if (l.people > 0) need.set(l.id, (need.get(l.id) || 0) + l.people);
  const reserve = []; // { id, sessionId, people }
  for (const [id, people] of need) {
    const { results } = await env.DB.prepare(
      "SELECT id, capacity, reserved, is_open FROM sessions WHERE brand = ?1 AND item_code = ?2 AND start_date = ?3 ORDER BY id"
    ).bind(brand, id, date).all();
    if (!results.length) continue;
    const fit = results.filter((s) => s.is_open === 1 && s.capacity - s.reserved >= people)
      .sort((x, y) => (y.capacity - y.reserved) - (x.capacity - x.reserved))[0];
    if (!fit) throw new HttpError(409, "sold_out", `「${ITEMS[id].name}」${date} 已額滿或不開放，請改選其他日期，或加 LINE 詢問`);
    reserve.push({ id, sessionId: fit.id, people });
  }
  const sessionOf = new Map(reserve.map((r) => [r.id, r.sessionId]));

  const day = taipei().ymdCompact;
  const payToken = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const payTokenHash = await sha256Hex(payToken);
  const details = JSON.stringify({ birthday: contact.birthday, emergency: { name: contact.emergencyName, phone: contact.emergencyPhone }, others });
  const stmts = [];
  stmts.push(env.DB.prepare(
    "INSERT INTO order_counters (brand, day, last_seq) VALUES (?1, ?2, 1) ON CONFLICT(brand, day) DO UPDATE SET last_seq = last_seq + 1"
  ).bind(brand, day));
  for (const r of reserve) {
    stmts.push(env.DB.prepare(
      "UPDATE sessions SET reserved = reserved + ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?2 AND reserved + ?1 <= capacity AND is_open = 1"
    ).bind(r.people, r.sessionId));
    stmts.push(env.DB.prepare("INSERT INTO reserve_guard (ok) SELECT CASE WHEN changes() = 1 THEN 1 END"));
  }
  const orderIdx = stmts.length;
  stmts.push(env.DB.prepare(
    `INSERT INTO orders (order_no, brand, status, travel_date, contact_name, contact_email, contact_phone, contact_line_id, lang,
                         total_amount, pax, source, payment_method, note, details, pay_token_hash)
     VALUES (${ORDER_NO_SQL}, ?1, 'pending', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`
  ).bind(brand, day, date, contact.name, contact.email, contact.phone, contact.lineId || null, lang, total, pax, source, method, note || null, details, payTokenHash));
  for (const l of lines) {
    stmts.push(env.DB.prepare(
      `INSERT INTO order_items (order_id, session_id, item_code, item_name, quantity, unit_price, line_total, participants, detail)
       VALUES ((SELECT id FROM orders WHERE order_no = ${ORDER_NO_SQL}), ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
    ).bind(brand, day, l.people > 0 ? sessionOf.get(l.id) ?? null : null, l.id, l.name, l.quantity, l.unitPrice, l.lineTotal, l.people || null, JSON.stringify({ a: l.a, b: l.b })));
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO order_events (order_id, actor, kind, text) VALUES ((SELECT id FROM orders WHERE order_no = ${ORDER_NO_SQL}), 'system', 'created', ?3)`
  ).bind(brand, day, `網站下單成立（${brand === "GI" ? "綠島館" : "龍洞館"}，${pax} 人，NT$ ${total.toLocaleString("en-US")}）`));

  if (reserve.length) stmts.push(env.DB.prepare("DELETE FROM reserve_guard")); // 保險絲表用完清空
  let results;
  try {
    results = await env.DB.batch(stmts);
  } catch (e) {
    if (String(e && e.message).includes("reserve_guard")) {
      throw new HttpError(409, "sold_out", "剛剛名額被訂走了，這一天已額滿或不開放，請改選其他日期，或加 LINE 詢問");
    }
    throw e;
  }
  const orderId = results[orderIdx].meta.last_row_id;
  const o = await env.DB.prepare("SELECT order_no, created_at, travel_date FROM orders WHERE id = ?1").bind(orderId).first();
  await sendOrderMail(env, orderId, "new_order"); // 沒設定寄信服務時只記錄、不寄；失敗不影響訂單
  return json({ ok: true, order_no: o.order_no, total, pax, status: "pending", pay_token: payToken, hold_until: holdUntil(o.created_at, o.travel_date) }, 201, cors);
}
