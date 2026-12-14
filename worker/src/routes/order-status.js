// 客人查訂單狀態：POST /api/public/order-status  { order_no, phone_last4 }（Ambre 12/14 定：訂單編號＋訂購人電話末 4 碼）
// 安全原則：
//   - 編號是流水號、容易猜，所以一定要配電話末 4 碼；兩個都對才回資料
//   - 編號不存在、電話不對 → 回一模一樣的「查不到」，不讓人分辨是哪個錯（避免拿來試哪些編號存在）
//   - 速率限制：同一個 IP 10 分鐘最多 15 次；同一張訂單 10 分鐘最多 5 次（擋住猜 4 碼）；全站 10 分鐘最多 600 次
//   - 鎖定（Ambre 12/15）：同一張訂單 24 小時內錯 10 次 → 鎖 24 小時，連對的也查不到（客人請加 LINE）
//   - 只回：訂單編號、館別、出發日、顯示用狀態。不回姓名、電話、Email、金額、項目
//   - 只放行網站來源（ALLOWED_ORIGINS）；用 POST＋JSON，查詢內容不會出現在網址或伺服器紀錄裡
// 不受 ORDERS_OPEN 影響（純讀取）；沒開放下單時本來就查不到任何訂單。
import { HttpError, json, readJson } from "../http.js";
import { corsHeaders, originAllowed } from "./public.js";
import { hit, ipKey } from "./public-orders.js";

const LIMITS = { perIp: 15, perOrder: 5, global: 600, windowSec: 600, lockFails: 10, lockUnits: 144 }; // 144 × 10 分鐘 = 24 小時

// 錯誤次數與鎖定都放在 rate_limits：bucket 存「到期的那一格（10 分鐘一格）」，到期前不會被清掉
async function failCount(env, orderNo, now) {
  const r = await env.DB.prepare(
    `INSERT INTO rate_limits (key, bucket, hits) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET hits = CASE WHEN bucket < ?3 THEN 1 ELSE hits + 1 END,
                                    bucket = CASE WHEN bucket < ?3 THEN ?2 ELSE bucket END
     RETURNING hits`
  ).bind("qs-fail:" + orderNo, now + LIMITS.lockUnits, now).first();
  return r ? r.hits : 1;
}
async function lockedUntil(env, orderNo, now) {
  const r = await env.DB.prepare("SELECT bucket FROM rate_limits WHERE key = ?1").bind("qs-lock:" + orderNo).first();
  return r && r.bucket >= now ? r.bucket : 0;
}
async function lock(env, orderNo, now) {
  await env.DB.prepare(
    `INSERT INTO rate_limits (key, bucket, hits) VALUES (?1, ?2, 1) ON CONFLICT(key) DO UPDATE SET bucket = ?2, hits = 1`
  ).bind("qs-lock:" + orderNo, now + LIMITS.lockUnits).run();
}
const lockedRes = (cors) => json({ ok: false, error: "locked", message: "這張訂單輸入錯誤太多次，已暫停查詢 24 小時。請加 LINE 告訴我們訂單編號，我們幫你查" }, 429, cors);
const ORDER_RE = /^(GI|LD)(\d{8})-?(\d{4})$/;

// 後台 7 種狀態 → 客人看到的 3 種（Ambre 12/14 依 Claude 建議定）
//   改期申請、已完成 → 已付款；退款申請 → 已付款（退款處理中）；已退款 → 已取消
export const PUBLIC_STATUS = {
  pending: { status: "pending", sub: null },
  paid: { status: "paid", sub: null },
  reschedule: { status: "paid", sub: null },
  completed: { status: "paid", sub: null },
  refund_req: { status: "paid", sub: "refund_processing" },
  refunded: { status: "cancelled", sub: null },
  cancelled: { status: "cancelled", sub: null },
};

export function normalizeOrderNo(v) {
  if (typeof v !== "string") return null;
  const m = v.replace(/[\s　]/g, "").toUpperCase().slice(0, 30).match(ORDER_RE);
  return m ? `${m[1]}${m[2]}-${m[3]}` : null;
}
const last4 = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length >= 4 ? d.slice(-4) : null;
};
const notFound = (cors) => json({ ok: false, error: "not_found", message: "查不到這張訂單，請確認訂單編號和電話末 4 碼" }, 404, cors);

export async function orderStatus({ request, env }) {
  const cors = corsHeaders(request, env, "GET, POST, OPTIONS");
  if (!originAllowed(request, env)) throw new HttpError(403, "bad_origin", "來源不允許");
  const ct = request.headers.get("content-type") || "";
  if (!ct.toLowerCase().startsWith("application/json")) throw new HttpError(415, "bad_type", "格式不支援");

  const bucket = Math.floor(Date.now() / 1000 / LIMITS.windowSec);
  if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM rate_limits WHERE bucket < ?1").bind(bucket - 1).run();
  const [mine, all] = [await hit(env, "qs-ip:" + (await ipKey(request)), bucket), await hit(env, "qs-all", bucket)];
  if (mine > LIMITS.perIp || all > LIMITS.global) {
    return json({ ok: false, error: "rate_limited", message: "查詢太頻繁，請 10 分鐘後再試，或加 LINE 詢問" }, 429, cors);
  }

  const body = await readJson(request, 2 * 1024);
  const orderNo = normalizeOrderNo(body.order_no);
  const p4 = typeof body.phone_last4 === "string" ? body.phone_last4.trim() : "";
  if (!orderNo || !/^\d{4}$/.test(p4)) {
    return json({ ok: false, error: "bad_input", message: "請輸入正確的訂單編號（例 GI20261210-0001）和電話末 4 碼" }, 400, cors);
  }
  // 同一張訂單的嘗試次數（不管對錯都算），擋住有人換 IP 一直猜 4 碼
  if ((await hit(env, "qs-ord:" + orderNo, bucket)) > LIMITS.perOrder) {
    return json({ ok: false, error: "rate_limited", message: "這張訂單查詢太頻繁，請 10 分鐘後再試，或加 LINE 詢問" }, 429, cors);
  }

  if (await lockedUntil(env, orderNo, bucket)) return lockedRes(cors);

  const o = await env.DB.prepare("SELECT order_no, brand, status, travel_date, contact_phone FROM orders WHERE order_no = ?1")
    .bind(orderNo).first();
  const want = o && last4(o.contact_phone);
  if (!o || !want || want !== p4) {
    // 不管編號存不存在都記錯誤次數，才不會從「有沒有被鎖」看出編號是真的
    if ((await failCount(env, orderNo, bucket)) >= LIMITS.lockFails) {
      await lock(env, orderNo, bucket);
      return lockedRes(cors);
    }
    return notFound(cors);
  }

  const s = PUBLIC_STATUS[o.status] || PUBLIC_STATUS.pending;
  return json({ ok: true, order_no: o.order_no, brand: o.brand, travel_date: o.travel_date, status: s.status, sub: s.sub }, 200, cors);
}
