import { HttpError, json, readJson, taipei } from "../http.js";
import { BRANDS, can, effectiveBrand } from "../perms.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLS = "id, brand, item_code, title, start_date, end_date, start_time, capacity, reserved, is_open, note";

function needEdit(member) {
  if (!can(member, "edit_slots")) throw new HttpError(403, "forbidden", "沒有這個權限");
}
function realDate(s) {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export async function listSessions({ env, url, member }) {
  if (!can(member, "view_orders")) throw new HttpError(403, "forbidden", "沒有這個權限");
  const brand = effectiveBrand(member, url.searchParams.get("brand"));
  if (brand === "FORBIDDEN") throw new HttpError(403, "forbidden", "沒有這一館的權限");
  const from = url.searchParams.get("from");
  const since = from && realDate(from) ? from : taipei().ymd;
  const { results } = await env.DB.prepare(
    `SELECT ${COLS} FROM sessions WHERE (?1 IS NULL OR brand = ?1) AND COALESCE(end_date, start_date) >= ?2
     ORDER BY start_date, COALESCE(start_time, ''), id LIMIT 500`
  ).bind(brand, since).all();
  return json({ sessions: results });
}

export async function createSession({ request, env, member }) {
  needEdit(member);
  const b = await readJson(request);
  if (!BRANDS.includes(b.brand)) throw new HttpError(400, "bad_brand", "館別不正確");
  if (member.brand_scope && member.brand_scope !== b.brand) throw new HttpError(403, "forbidden", "沒有這一館的權限");
  const itemCode = typeof b.item_code === "string" ? b.item_code.trim().slice(0, 60) : "";
  const title = typeof b.title === "string" ? b.title.trim().slice(0, 80) : "";
  if (!itemCode || !title) throw new HttpError(400, "missing", "請填項目代碼與名稱");
  if (!realDate(b.start_date)) throw new HttpError(400, "bad_date", "開始日期格式要是 YYYY-MM-DD");
  if (b.end_date != null && b.end_date !== "" && (!realDate(b.end_date) || b.end_date < b.start_date)) throw new HttpError(400, "bad_date", "結束日期不正確");
  if (b.start_time != null && b.start_time !== "" && !TIME_RE.test(b.start_time)) throw new HttpError(400, "bad_time", "時段格式要是 HH:MM");
  const cap = Number(b.capacity);
  if (!Number.isInteger(cap) || cap < 0 || cap > 999) throw new HttpError(400, "bad_capacity", "額度要是 0–999 的整數");
  try {
    const r = await env.DB.prepare(
      `INSERT INTO sessions (brand, item_code, title, start_date, end_date, start_time, capacity) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    ).bind(b.brand, itemCode, title, b.start_date, b.end_date || null, b.start_time || null, cap).run();
    return json({ ok: true, id: r.meta.last_row_id }, 201);
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) throw new HttpError(409, "duplicate", "同館同項目同一天已經有梯次了");
    throw e;
  }
}

// 統一儲存：整批一起改，要帶 confirm:true（畫面上的「二次確認」）。任何一個梯次額度低於已訂人數，整批都不改。
export async function saveCapacities({ request, env, member }) {
  needEdit(member);
  const b = await readJson(request);
  if (b.confirm !== true) throw new HttpError(400, "not_confirmed", "需要再確認一次才會儲存");
  const changes = Array.isArray(b.changes) ? b.changes : [];
  if (!changes.length) throw new HttpError(400, "empty", "沒有要儲存的修改");
  if (changes.length > 200) throw new HttpError(400, "too_many", "一次最多改 200 筆");
  const ids = new Set();
  for (const c of changes) {
    if (!Number.isInteger(c.id) || !Number.isInteger(c.capacity) || c.capacity < 0 || c.capacity > 999) throw new HttpError(400, "bad_capacity", "額度要是 0–999 的整數");
    if (ids.has(c.id)) throw new HttpError(400, "duplicate", "同一個梯次重複了");
    ids.add(c.id);
  }
  const { results } = await env.DB.prepare(
    `SELECT id, brand, title, start_date, reserved FROM sessions WHERE id IN (${[...ids].map((_, i) => "?" + (i + 1)).join(",")})`
  ).bind(...ids).all();
  if (results.length !== ids.size) throw new HttpError(404, "not_found", "有梯次不存在");
  const byId = new Map(results.map((r) => [r.id, r]));
  const bad = [];
  for (const c of changes) {
    const s = byId.get(c.id);
    if (member.brand_scope && member.brand_scope !== s.brand) throw new HttpError(403, "forbidden", "沒有這一館的權限");
    if (c.capacity < s.reserved) bad.push(`${s.title}（${s.start_date}）已訂 ${s.reserved} 人，額度不能低於這個數字`);
  }
  if (bad.length) throw new HttpError(409, "below_reserved", bad.join("；"));
  await env.DB.batch(changes.map((c) =>
    env.DB.prepare("UPDATE sessions SET capacity = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?1").bind(c.id, c.capacity)
  ));
  return json({ ok: true, updated: changes.length });
}

export async function setOpen({ request, env, member, params }) {
  needEdit(member);
  const b = await readJson(request);
  if (typeof b.is_open !== "boolean") throw new HttpError(400, "bad_value", "值不正確");
  const s = await env.DB.prepare("SELECT id, brand FROM sessions WHERE id = ?1").bind(Number(params.id)).first();
  if (!s) throw new HttpError(404, "not_found", "找不到梯次");
  if (member.brand_scope && member.brand_scope !== s.brand) throw new HttpError(403, "forbidden", "沒有這一館的權限");
  await env.DB.prepare("UPDATE sessions SET is_open = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?1").bind(s.id, b.is_open ? 1 : 0).run();
  return json({ ok: true });
}
