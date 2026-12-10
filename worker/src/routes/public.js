// 公開端點（不需登入）：給預訂頁讀名額、送訂單。
// 原則：只回必要欄位、不回任何訂單或個資；CORS 只放行 ALLOWED_ORIGINS 內的網站。
import { HttpError, json, taipei } from "../http.js";
import { BRANDS } from "../perms.js";

export const DEFAULT_ALLOWED_ORIGINS = "https://thereefdivingresort-code.github.io,https://divegreenisland.com";

export function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS).split(",").map((s) => s.trim()).filter(Boolean);
}
export function originAllowed(request, env) {
  const o = request.headers.get("origin");
  return !!o && allowedOrigins(env).includes(o);
}
// 允許的來源才加 CORS 標頭；Vary: Origin 避免快取把別人的標頭給錯對象
export function corsHeaders(request, env, methods = "GET, OPTIONS") {
  const h = { vary: "Origin" };
  if (originAllowed(request, env)) {
    h["access-control-allow-origin"] = request.headers.get("origin");
    h["access-control-allow-methods"] = methods;
    h["access-control-allow-headers"] = "content-type";
    h["access-control-max-age"] = "600";
  }
  return h;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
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

// GET /api/public/availability?brand=GI|LD&from=YYYY-MM-DD&to=YYYY-MM-DD
// 只回 item_code、start_date、start_time、remaining（額度－已訂）、is_open。
export async function availability({ request, env, url }) {
  const cors = corsHeaders(request, env);
  const brand = url.searchParams.get("brand");
  if (!BRANDS.includes(brand)) throw new HttpError(400, "bad_brand", "館別不正確");
  const today = taipei().ymd;
  const fromQ = url.searchParams.get("from");
  const toQ = url.searchParams.get("to");
  if (fromQ && !realDate(fromQ)) throw new HttpError(400, "bad_date", "from 日期格式要是 YYYY-MM-DD");
  if (toQ && !realDate(toQ)) throw new HttpError(400, "bad_date", "to 日期格式要是 YYYY-MM-DD");
  const from = fromQ || today;
  const to = toQ || addDays(from, 120);
  if (to < from) throw new HttpError(400, "bad_range", "to 不能早於 from");
  if (addDays(from, 400) < to) throw new HttpError(400, "bad_range", "一次最多查 400 天");
  const { results } = await env.DB.prepare(
    `SELECT item_code, start_date, start_time, capacity, reserved, is_open FROM sessions
     WHERE brand = ?1 AND start_date >= ?2 AND start_date <= ?3
     ORDER BY start_date, COALESCE(start_time, ''), id LIMIT 1000`
  ).bind(brand, from, to).all();
  const sessions = results.map((r) => ({
    item_code: r.item_code,
    start_date: r.start_date,
    start_time: r.start_time || null,
    remaining: Math.max(0, r.capacity - r.reserved),
    is_open: r.is_open === 1,
  }));
  return json({ brand, from, to, sessions }, 200, { ...cors, "cache-control": "public, max-age=10" });
}
