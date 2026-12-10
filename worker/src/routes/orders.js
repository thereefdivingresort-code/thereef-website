import { HttpError, json, readJson } from "../http.js";
import { can, effectiveBrand } from "../perms.js";

export const STATUS_LABEL = {
  pending: "待付款",
  paid: "已付款",
  reschedule: "改期申請",
  refund_req: "退款申請",
  refunded: "已退款",
  completed: "已完成",
  cancelled: "已取消",
};
const TERMINAL = ["cancelled", "refunded"]; // 已取消／已退款後不能再改狀態（名額已釋放）

function need(member, perm) {
  if (!can(member, perm)) throw new HttpError(403, "forbidden", "沒有這個權限");
}
function brandOr403(member, requested) {
  const b = effectiveBrand(member, requested);
  if (b === "FORBIDDEN") throw new HttpError(403, "forbidden", "沒有這一館的權限");
  return b;
}

const LIST_COLS = `o.id, o.order_no, o.brand, o.status, o.travel_date, o.contact_name, o.total_amount, o.pax, o.source,
  o.created_at, (SELECT group_concat(item_name, '、') FROM order_items WHERE order_id = o.id) AS items`;

export async function listOrders({ env, url, member }) {
  need(member, "view_orders");
  const brand = brandOr403(member, url.searchParams.get("brand"));
  const status = url.searchParams.get("status");
  if (status && !STATUS_LABEL[status]) throw new HttpError(400, "bad_status", "狀態不正確");
  const { results } = await env.DB.prepare(
    `SELECT ${LIST_COLS} FROM orders o WHERE (?1 IS NULL OR o.brand = ?1) AND (?2 IS NULL OR o.status = ?2)
     ORDER BY o.created_at DESC, o.id DESC LIMIT 500`
  ).bind(brand, status || null).all();
  return json({ orders: results });
}

export async function getOrder({ env, member, params }) {
  need(member, "view_orders");
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id = ?1").bind(Number(params.id)).first();
  if (!o) throw new HttpError(404, "not_found", "找不到訂單");
  if (member.brand_scope && member.brand_scope !== o.brand) throw new HttpError(403, "forbidden", "沒有這一館的權限");
  const items = (await env.DB.prepare("SELECT * FROM order_items WHERE order_id = ?1 ORDER BY id").bind(o.id).all()).results;
  const events = (await env.DB.prepare("SELECT at, actor, kind, text FROM order_events WHERE order_id = ?1 ORDER BY id").bind(o.id).all()).results;
  return json({ order: o, items, events });
}

export async function setStatus({ request, env, member, params }) {
  need(member, "manage_orders");
  const body = await readJson(request);
  const status = body.status;
  if (!STATUS_LABEL[status]) throw new HttpError(400, "bad_status", "狀態不正確");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  let last5 = null;
  if (body.bank_last5 != null && body.bank_last5 !== "") {
    if (!/^\d{5}$/.test(String(body.bank_last5))) throw new HttpError(400, "bad_last5", "匯款末五碼要是 5 位數字");
    last5 = String(body.bank_last5);
  }
  let method = null;
  if (body.payment_method != null && body.payment_method !== "") {
    if (!["transfer", "paypal", "payuni"].includes(body.payment_method)) throw new HttpError(400, "bad_method", "付款方式不正確");
    method = body.payment_method;
  }

  const o = await env.DB.prepare("SELECT id, brand, status FROM orders WHERE id = ?1").bind(Number(params.id)).first();
  if (!o) throw new HttpError(404, "not_found", "找不到訂單");
  if (member.brand_scope && member.brand_scope !== o.brand) throw new HttpError(403, "forbidden", "沒有這一館的權限");
  if (TERMINAL.includes(o.status)) throw new HttpError(409, "terminal", `訂單已是「${STATUS_LABEL[o.status]}」，不能再改狀態`);

  const stmts = [
    env.DB.prepare(
      `UPDATE orders SET status = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'),
         paid_at = CASE WHEN ?2 = 'paid' AND paid_at IS NULL THEN strftime('%Y-%m-%dT%H:%M:%SZ','now') ELSE paid_at END,
         bank_last5 = COALESCE(?3, bank_last5), payment_method = COALESCE(?4, payment_method)
       WHERE id = ?1`
    ).bind(o.id, status, last5, method),
    env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, ?2, 'status', ?3)").bind(
      o.id, member.email, `${STATUS_LABEL[o.status]} → ${STATUS_LABEL[status]}${note ? "：" + note : ""}`
    ),
  ];
  if (TERMINAL.includes(status)) {
    // 取消／退款：把這筆訂單佔用的名額還回梯次（只做一次，因為終態不能再改）
    stmts.push(
      env.DB.prepare(
        `UPDATE sessions SET reserved = MAX(0, reserved - COALESCE(
           (SELECT SUM(participants) FROM order_items WHERE order_id = ?1 AND session_id = sessions.id), 0)),
           updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
         WHERE id IN (SELECT session_id FROM order_items WHERE order_id = ?1 AND session_id IS NOT NULL)`
      ).bind(o.id)
    );
  }
  await env.DB.batch(stmts);
  return json({ ok: true, status });
}

export async function addNote({ request, env, member, params }) {
  need(member, "manage_orders");
  const body = await readJson(request);
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 500) : "";
  if (!text) throw new HttpError(400, "empty", "請輸入內容");
  const o = await env.DB.prepare("SELECT id, brand FROM orders WHERE id = ?1").bind(Number(params.id)).first();
  if (!o) throw new HttpError(404, "not_found", "找不到訂單");
  if (member.brand_scope && member.brand_scope !== o.brand) throw new HttpError(403, "forbidden", "沒有這一館的權限");
  await env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, ?2, 'note', ?3)").bind(o.id, member.email, text).run();
  return json({ ok: true });
}

// CSV：開頭字元是 = + - @ 的欄位前面加 ' ，避免用 Excel 開啟時被當成公式。
function csvCell(v) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export async function exportCsv({ env, url, member }) {
  need(member, "view_reports");
  const brand = brandOr403(member, url.searchParams.get("brand"));
  const { results } = await env.DB.prepare(
    `SELECT ${LIST_COLS}, o.contact_email, o.contact_phone FROM orders o WHERE (?1 IS NULL OR o.brand = ?1) ORDER BY o.created_at DESC, o.id DESC`
  ).bind(brand).all();
  const head = ["訂單編號", "館別", "狀態", "訂購人", "電話", "Email", "出發日期", "項目", "人數", "來源", "金額", "建立時間(UTC)"];
  const rows = results.map((r) => [
    r.order_no, r.brand === "GI" ? "綠島館" : "龍洞館", STATUS_LABEL[r.status], r.contact_name, r.contact_phone, r.contact_email,
    r.travel_date, r.items, r.pax, r.source, r.total_amount, r.created_at,
  ]);
  const text = "﻿" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return new Response(text, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="thereef-orders.csv"',
      "cache-control": "no-store",
    },
  });
}
