import { HttpError, json, readJson } from "../http.js";
import { BRANDS, ROLE_PERMS, can } from "../perms.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function needManage(member) {
  if (!can(member, "manage_members")) throw new HttpError(403, "forbidden", "沒有這個權限");
}
function cleanBrand(v) {
  if (v == null || v === "") return null;
  if (!BRANDS.includes(v)) throw new HttpError(400, "bad_brand", "館別不正確");
  return v;
}

export async function listMembers({ env, member }) {
  needManage(member);
  const members = (await env.DB.prepare(
    "SELECT id, email, display_name, role, brand_scope, is_active, last_login_at FROM admin_members ORDER BY id"
  ).all()).results;
  const roles = (await env.DB.prepare("SELECT code, label, description FROM roles ORDER BY rowid").all()).results;
  return json({ members, roles: roles.map((r) => ({ ...r, perms: ROLE_PERMS[r.code] || [] })) });
}

export async function addMember({ request, env, member }) {
  needManage(member);
  const b = await readJson(request);
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, "bad_email", "Email 格式不正確");
  if (!ROLE_PERMS[b.role]) throw new HttpError(400, "bad_role", "角色不正確");
  const scope = cleanBrand(b.brand_scope);
  const name = typeof b.display_name === "string" ? b.display_name.trim().slice(0, 40) || null : null;
  try {
    const r = await env.DB.prepare("INSERT INTO admin_members (email, display_name, role, brand_scope) VALUES (?1, ?2, ?3, ?4)")
      .bind(email, name, b.role, scope).run();
    return json({ ok: true, id: r.meta.last_row_id }, 201);
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) throw new HttpError(409, "duplicate", "這個 email 已經在名單裡了");
    throw e;
  }
}

export async function updateMember({ request, env, member, params }) {
  needManage(member);
  const b = await readJson(request);
  const id = Number(params.id);
  const target = await env.DB.prepare("SELECT id, email, role, is_active FROM admin_members WHERE id = ?1").bind(id).first();
  if (!target) throw new HttpError(404, "not_found", "找不到成員");

  const sets = [];
  const vals = [];
  const add = (col, v) => { vals.push(v); sets.push(`${col} = ?${vals.length + 1}`); };
  let newRole = target.role;
  let newActive = target.is_active;
  if (b.role !== undefined) {
    if (!ROLE_PERMS[b.role]) throw new HttpError(400, "bad_role", "角色不正確");
    newRole = b.role; add("role", b.role);
  }
  if (b.brand_scope !== undefined) add("brand_scope", cleanBrand(b.brand_scope));
  if (b.is_active !== undefined) {
    if (typeof b.is_active !== "boolean") throw new HttpError(400, "bad_value", "值不正確");
    newActive = b.is_active ? 1 : 0; add("is_active", newActive);
  }
  if (b.display_name !== undefined) add("display_name", typeof b.display_name === "string" ? b.display_name.trim().slice(0, 40) || null : null);
  if (!sets.length) throw new HttpError(400, "empty", "沒有要修改的內容");

  // 防鎖死：不能改自己的角色或停用自己；也不能讓名單裡沒有任何啟用中的擁有者。
  if (target.id === member.id && (newRole !== target.role || newActive !== target.is_active)) {
    throw new HttpError(409, "self", "不能修改自己的角色或停用自己，請由另一位擁有者操作");
  }
  const losesOwner = target.role === "owner" && target.is_active === 1 && (newRole !== "owner" || newActive !== 1);
  if (losesOwner) {
    const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_members WHERE role = 'owner' AND is_active = 1 AND id <> ?1").bind(id).first()).n;
    if (n === 0) throw new HttpError(409, "last_owner", "至少要保留一位啟用中的擁有者");
  }
  await env.DB.prepare(`UPDATE admin_members SET ${sets.join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?1`).bind(id, ...vals).run();
  return json({ ok: true });
}
