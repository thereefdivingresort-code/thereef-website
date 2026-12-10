// 金流：建立付款單（給預訂頁）、接收 PAYUNi 付款通知並回寫訂單、客人付完導回。
// 全部「沒設定 PAYUNI_* 就不啟用」。真商店代號與金鑰由 Ambre 自己貼進 Cloudflare（PAYUNi 審核通過後）。
import { HttpError, json, readJson } from "../http.js";
import { buildUppRequest, configured, merTradeNoOf, NOTIFY_OK_BODY, verifyNotify } from "../payuni.js";
import { corsHeaders, originAllowed } from "./public.js";
import { sha256Hex } from "./public-orders.js";
import { sendOrderMail } from "../mailer.js";

const SITE_DEFAULT = "https://divegreenisland.com";
const brandPage = (brand) => (brand === "LD" ? "/longdong/booking/" : "/booking/");

// POST /api/public/pay  { order_no, pay_token } → { action, fields }（預訂頁用隱藏表單 POST 到 action）
export async function createPayment({ request, env, url }) {
  const cors = corsHeaders(request, env, "GET, POST, OPTIONS");
  if (String(env.ORDERS_OPEN).toLowerCase() !== "true") throw new HttpError(503, "orders_closed", "線上下單尚未開放");
  if (!originAllowed(request, env)) throw new HttpError(403, "bad_origin", "來源不允許");
  if (!configured(env)) throw new HttpError(503, "pay_not_configured", "線上刷卡尚未開通");
  const b = await readJson(request, 4 * 1024);
  const orderNo = typeof b.order_no === "string" ? b.order_no : "", token = typeof b.pay_token === "string" ? b.pay_token : "";
  if (!/^(GI|LD)\d{8}-\d{4}$/.test(orderNo) || !/^[0-9a-f]{32}$/.test(token)) throw new HttpError(400, "bad_request", "資料不正確");
  const o = await env.DB.prepare("SELECT * FROM orders WHERE order_no = ?1").bind(orderNo).first();
  if (!o || !o.pay_token_hash || o.pay_token_hash !== (await sha256Hex(token))) throw new HttpError(404, "not_found", "找不到訂單");
  if (o.status !== "pending") throw new HttpError(409, "not_payable", "這筆訂單目前不能付款");
  const site = (env.SITE_URL || SITE_DEFAULT).replace(/\/+$/, "");
  const req = await buildUppRequest(env, o, {
    returnUrl: `${url.origin}/api/payuni/return`,
    notifyUrl: `${url.origin}/api/payuni/notify`,
  });
  await env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, 'system', 'payment', '建立 PAYUNi 付款單')").bind(o.id).run();
  return json({ ok: true, ...req, site_return: site + brandPage(o.brand) }, 200, cors);
}

async function formFields(request) {
  const text = await request.text();
  if (text.length > 16 * 1024) throw new HttpError(413, "too_large", "資料太大");
  const out = {};
  for (const [k, v] of new URLSearchParams(text)) out[k] = v;
  return out;
}

// 依通知內容回寫訂單。回傳 { result }，result：paid｜duplicate｜ignored_closed｜failed_recorded
export async function applyPaymentResult(env, data) {
  const o = await env.DB.prepare("SELECT * FROM orders WHERE replace(order_no, '-', '') = ?1").bind(String(data.MerTradeNo || "")).first();
  if (!o) throw new HttpError(404, "no_order", "找不到訂單");
  if (String(data.MerID || "") !== String(env.PAYUNI_MERCHANT_ID)) throw new HttpError(400, "bad_merchant", "商店代號不符");
  if (Number(data.TradeAmt) !== o.total_amount) {
    await env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, 'system', 'payment', ?2)")
      .bind(o.id, `付款通知金額 ${String(data.TradeAmt).slice(0, 12)} 與訂單金額 ${o.total_amount} 不符，沒有回寫，請人工確認`).run();
    throw new HttpError(400, "amount_mismatch", "金額不符");
  }
  const success = data.Status === "SUCCESS" && String(data.TradeStatus) === "1";
  if (!success) {
    await env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, 'system', 'payment', ?2)")
      .bind(o.id, `付款未成功（Status=${String(data.Status).slice(0, 20)}，TradeStatus=${String(data.TradeStatus).slice(0, 5)}）`).run();
    return { result: "failed_recorded", orderId: o.id };
  }
  // 冪等：只有「待付款」會被改成已付款；用條件式 UPDATE，重複通知（或同時兩筆）只會有一筆生效
  const [upd] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE orders SET status = 'paid', paid_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), payment_method = 'payuni', pay_ref = ?2,
         updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?1 AND status = 'pending'`
    ).bind(o.id, String(data.TradeNo || "").slice(0, 40) || null),
    env.DB.prepare(
      `INSERT INTO order_events (order_id, actor, kind, text)
       SELECT ?1, 'system', 'payment', ?2 WHERE changes() = 1`
    ).bind(o.id, `PAYUNi 付款成功，自動改為已付款（交易編號 ${String(data.TradeNo || "").slice(0, 40)}）`),
  ]);
  if (upd.meta.changes === 1) return { result: "paid", orderId: o.id };
  if (o.status === "cancelled" || o.status === "refunded") {
    await env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, 'system', 'payment', ?2)")
      .bind(o.id, `已${o.status === "cancelled" ? "取消" : "退款"}的訂單收到付款通知（交易編號 ${String(data.TradeNo || "").slice(0, 40)}），名額已釋放，需要人工處理`).run();
    return { result: "ignored_closed", orderId: o.id };
  }
  return { result: "duplicate", orderId: o.id };
}

// POST /api/payuni/notify（PAYUNi 伺服器 → 這裡；form-urlencoded）。驗簽失敗一律不動訂單。
export async function payuniNotify({ request, env }) {
  if (!configured(env)) throw new HttpError(503, "pay_not_configured", "尚未設定");
  const form = await formFields(request);
  let data;
  try { data = await verifyNotify(env, form); } catch { throw new HttpError(400, "bad_signature", "驗證失敗"); }
  const r = await applyPaymentResult(env, data);
  if (r.result === "paid") await sendOrderMail(env, r.orderId, "paid"); // 只有第一次真的改成已付款才寄確認信
  return new Response(NOTIFY_OK_BODY, { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

// POST /api/payuni/return（客人付完，瀏覽器被導回）：只做「導回網站」，不在這裡改訂單（以 notify 為準）
export async function payuniReturn({ request, env }) {
  const site = (env.SITE_URL || SITE_DEFAULT).replace(/\/+$/, "");
  let dest = site + "/booking/";
  try {
    const form = await formFields(request);
    const data = await verifyNotify(env, form);
    const no = String(data.MerTradeNo || "");
    const brand = no.startsWith("LD") ? "LD" : "GI";
    const orderNo = /^(GI|LD)\d{12}$/.test(no) ? no.slice(0, 10) + "-" + no.slice(10) : "";
    dest = site + brandPage(brand) + "?pay=" + (data.Status === "SUCCESS" && String(data.TradeStatus) === "1" ? "ok" : "fail") + (orderNo ? "&order=" + orderNo : "");
  } catch { /* 驗不過就導回預訂頁，不顯示結果 */ }
  return new Response(null, { status: 303, headers: { location: dest, "cache-control": "no-store" } });
}
