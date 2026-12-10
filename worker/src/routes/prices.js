// 價格與課程：後台可改價格（只改數字）。流程：編輯 → 儲存草稿（二次確認）→ 試算檢查 → 發布（二次確認）。
// 發布只是在資料庫記一筆版本；網站的 prices.json 由 GitHub Actions（sync-prices）定時從 /api/public/prices-published 取最新版、
// 通過 npm test 後 commit 並重新部署（不需要任何 GitHub 金鑰放在 Worker）。
// 改價規則與檢查都在 src/assets/js/pricing-edit.js（Worker 與同步腳本共用）。
import prices from "../../../src/_data/prices.json" with { type: "json" };
import tests from "../../../src/_data/price-tests.json" with { type: "json" };
import Pricing from "../../../src/assets/js/pricing.js";
import Edit from "../../../src/assets/js/pricing-edit.js";
import { HttpError, json, readJson } from "../http.js";
import { can } from "../perms.js";

function needEdit(member) {
  if (!can(member, "edit_prices")) throw new HttpError(403, "forbidden", "沒有改價格的權限");
}
async function sha256Hex(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const canon = (map) => JSON.stringify(Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]])));

async function latestVersion(env) {
  return env.DB.prepare("SELECT id, data, published_by, published_at, note FROM price_versions ORDER BY id DESC LIMIT 1").first();
}
// 目前「要上線」的價目表＝網站打包進來的 prices.json，再套上最新發布版本的價格
export function effective(version) {
  if (!version) return prices;
  const map = JSON.parse(version.data);
  const known = Edit.itemsOf(prices);
  const use = {};
  for (const [id, v] of Object.entries(map)) if (known[id]) use[id] = v;
  return Edit.applyMap(prices, use);
}
function isSynced(version) {
  if (!version) return true;
  const map = JSON.parse(version.data);
  const known = Edit.itemsOf(prices);
  return Object.entries(map).every(([id, v]) => !known[id] || Edit.same(Edit.valuesOf(known[id]), v));
}
async function getDraft(env) {
  return env.DB.prepare("SELECT data, updated_by, updated_at, checked_hash FROM price_draft WHERE id = 1").first();
}

export async function listPrices({ env, member }) {
  if (!can(member, "view_orders")) throw new HttpError(403, "forbidden", "沒有這個權限");
  const version = await latestVersion(env);
  const data = effective(version);
  const d = await getDraft(env);
  let draft = null;
  if (d) {
    const map = JSON.parse(d.data);
    draft = {
      items: map, updatedBy: d.updated_by, updatedAt: d.updated_at,
      checked: d.checked_hash === (await sha256Hex(d.data)),
      changes: Edit.changesOf(data, map),
    };
  }
  const hist = (await env.DB.prepare("SELECT id, published_by, published_at, note, changes FROM price_versions ORDER BY id DESC LIMIT 5").all()).results;
  return json({
    currency: data.currency, syncedAt: prices["_同步時間"], groups: data.groups,
    editable: can(member, "edit_prices"),
    published: version ? { id: version.id, by: version.published_by, at: version.published_at, synced: isSynced(version) } : null,
    draft,
    history: hist.map((h) => ({ id: h.id, by: h.published_by, at: h.published_at, note: h.note, changes: JSON.parse(h.changes) })),
  });
}

// 儲存草稿（整份取代）。要帶 confirm:true（畫面上的「二次確認」）。傳空的＝清掉草稿。
export async function saveDraft({ request, env, member }) {
  needEdit(member);
  const b = await readJson(request);
  if (b.confirm !== true) throw new HttpError(400, "not_confirmed", "需要再確認一次才會儲存");
  if (!b.items || typeof b.items !== "object" || Array.isArray(b.items)) throw new HttpError(400, "bad_items", "資料格式不正確");
  const data = effective(await latestVersion(env));
  const { map, errors } = Edit.normalize(data, b.items);
  if (errors.length) throw new HttpError(400, "bad_price", errors.slice(0, 5).join("；"));
  if (!Object.keys(map).length) {
    await env.DB.prepare("DELETE FROM price_draft WHERE id = 1").run();
    return json({ ok: true, cleared: true });
  }
  await env.DB.prepare(
    `INSERT INTO price_draft (id, data, updated_by, updated_at, checked_hash) VALUES (1, ?1, ?2, strftime('%Y-%m-%dT%H:%M:%SZ','now'), NULL)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at, checked_hash = NULL`
  ).bind(canon(map), member.email).run();
  return json({ ok: true, count: Object.keys(map).length });
}

export async function discardDraft({ env, member }) {
  needEdit(member);
  await env.DB.prepare("DELETE FROM price_draft WHERE id = 1").run();
  return json({ ok: true });
}

// 試算檢查：結構規則＋各種人數數量重算＋受影響的驗算情境（改價前後）。通過才記下「這份草稿檢查過了」。
export async function checkDraft({ env, member }) {
  needEdit(member);
  const d = await getDraft(env);
  if (!d) throw new HttpError(404, "no_draft", "目前沒有草稿，請先儲存草稿");
  const data = effective(await latestVersion(env));
  const r = Edit.check(data, JSON.parse(d.data), tests, Pricing);
  const hash = r.ok ? await sha256Hex(d.data) : null;
  await env.DB.prepare("UPDATE price_draft SET checked_hash = ?1 WHERE id = 1").bind(hash).run();
  return json({ ok: r.ok, errors: r.errors, warnings: r.warnings, changes: r.changes, affected: r.affected });
}

// 發布：草稿必須剛通過試算檢查（內容沒再改過），再按一次確認。
export async function publishDraft({ request, env, member }) {
  needEdit(member);
  const b = await readJson(request);
  if (b.confirm !== true) throw new HttpError(400, "not_confirmed", "需要再確認一次才會發布");
  const d = await getDraft(env);
  if (!d) throw new HttpError(404, "no_draft", "目前沒有草稿");
  if (d.checked_hash !== (await sha256Hex(d.data))) throw new HttpError(409, "not_checked", "這份草稿還沒通過試算檢查（或檢查後又改過），請先按「試算檢查」");
  const cur = await latestVersion(env);
  const data = effective(cur);
  const r = Edit.check(data, JSON.parse(d.data), tests, Pricing);
  if (!r.ok) throw new HttpError(409, "check_failed", "試算檢查沒過：" + r.errors.slice(0, 3).join("；"));
  const full = Edit.currentMap(Edit.applyMap(data, r.map));
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 200) : "";
  await env.DB.batch([
    env.DB.prepare("INSERT INTO price_versions (data, changes, note, published_by) VALUES (?1, ?2, ?3, ?4)")
      .bind(JSON.stringify(full), JSON.stringify(r.changes), note || null, member.email),
    env.DB.prepare("DELETE FROM price_draft WHERE id = 1"),
  ]);
  return json({ ok: true, changes: r.changes.length });
}

// 公開（給 GitHub Actions 取最新發布版；價格本來就是公開資訊）。沒發布過＝version:null。
export async function publishedPrices({ env }) {
  const v = await latestVersion(env);
  if (!v) return json({ version: null });
  return json({ version: v.id, published_at: v.published_at, items: JSON.parse(v.data) });
}
