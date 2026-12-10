import { HttpError, json, taipei } from "../http.js";
import { can, effectiveBrand } from "../perms.js";

export async function dashboard({ env, url, member }) {
  if (!can(member, "view_orders")) throw new HttpError(403, "forbidden", "沒有這個權限");
  const brand = effectiveBrand(member, url.searchParams.get("brand"));
  if (brand === "FORBIDDEN") throw new HttpError(403, "forbidden", "沒有這一館的權限");
  const t = taipei();
  const showMoney = can(member, "view_reports");
  const live = "status NOT IN ('cancelled', 'refunded')";

  const month = await env.DB.prepare(
    `SELECT COUNT(*) AS n, COALESCE(SUM(total_amount), 0) AS amt FROM orders WHERE ${live} AND created_at >= ?2 AND (?1 IS NULL OR brand = ?1)`
  ).bind(brand, t.monthStartUtcIso).first();
  const waiting = await env.DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE status = 'pending' AND (?1 IS NULL OR brand = ?1)`).bind(brand).first();
  const week = await env.DB.prepare(
    `SELECT COALESCE(SUM(pax), 0) AS n FROM orders WHERE ${live} AND travel_date BETWEEN ?2 AND ?3 AND (?1 IS NULL OR brand = ?1)`
  ).bind(brand, t.weekStart, t.weekEnd).first();
  const requests = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM orders WHERE status IN ('reschedule', 'refund_req') AND (?1 IS NULL OR brand = ?1)`
  ).bind(brand).first();
  const sources = (await env.DB.prepare(
    `SELECT COALESCE(source, '（未帶）') AS source, COUNT(*) AS n FROM orders WHERE ${live} AND created_at >= ?2 AND (?1 IS NULL OR brand = ?1)
     GROUP BY 1 ORDER BY n DESC LIMIT 8`
  ).bind(brand, t.monthStartUtcIso).all()).results;
  const latest = (await env.DB.prepare(
    `SELECT id, order_no, brand, contact_name, total_amount, status FROM orders WHERE (?1 IS NULL OR brand = ?1) ORDER BY created_at DESC, id DESC LIMIT 5`
  ).bind(brand).all()).results;

  return json({
    monthCount: month.n,
    monthAmount: showMoney ? month.amt : null,
    waiting: waiting.n,
    weekPax: week.n,
    requests: requests.n,
    sources,
    latest,
    weekRange: [t.weekStart, t.weekEnd],
  });
}
