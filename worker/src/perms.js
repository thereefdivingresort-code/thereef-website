// 權限：角色對應可做的事。角色名稱與範圍依 B 定稿提案（名稱標示「待定」），Ambre 可改。
export const ALL_PERMS = ["view_orders", "manage_orders", "edit_prices", "edit_slots", "view_reports", "manage_members"];

export const ROLE_PERMS = {
  owner: ALL_PERMS,
  manager: ["view_orders", "manage_orders", "edit_prices", "edit_slots", "view_reports"],
  counter: ["view_orders", "manage_orders"],
  viewer: ["view_orders"],
};

export const BRANDS = ["GI", "LD"];

export function can(member, perm) {
  return !!member && (ROLE_PERMS[member.role] || []).includes(perm);
}

// 成員可限定只看某一館；回傳這次查詢實際要用的館別（null＝兩館）。
export function effectiveBrand(member, requested) {
  const want = requested && BRANDS.includes(requested) ? requested : null;
  if (member.brand_scope) {
    if (want && want !== member.brand_scope) return "FORBIDDEN";
    return member.brand_scope;
  }
  return want;
}
