// 待付款訂單逾期自動取消（Cloudflare Cron Trigger 每小時跑一次）。
// 規則（Ambre 12/10 同意先照這個跑，天數是依一般訂房做法的暫定值，之後可調）：
//   一般：建立後超過 48 小時還是「待付款」→ 自動改「已取消」
//   出發日在下單當天起 3 天內：超過 24 小時就取消
//   客人已填匯款末五碼的（bank_last5 不是空的）不自動取消，留給櫃台人工對帳
// 取消 = 跟後台手動取消一樣：還名額、寫一筆 order_events（actor=system）。條件式更新，跟人工操作同時發生也不會重複還名額。
export const EXPIRE_HOURS = 48;
export const EXPIRE_HOURS_NEAR = 24;
export const NEAR_DAYS = 3;
export const EXPIRE_MARK = "逾期自動取消";

const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

export async function expirePending(env, now = new Date()) {
  const cut48 = iso(new Date(now.getTime() - EXPIRE_HOURS * 3600e3));
  const cut24 = iso(new Date(now.getTime() - EXPIRE_HOURS_NEAR * 3600e3));
  const rows = (await env.DB.prepare(
    `SELECT id, order_no FROM orders
      WHERE status = 'pending' AND bank_last5 IS NULL
        AND ( created_at <= ?1
              OR (created_at <= ?2 AND travel_date IS NOT NULL
                  AND date(travel_date, '-' || ?3 || ' days') <= date(created_at, '+8 hours')) )
      ORDER BY id LIMIT 200`
  ).bind(cut48, cut24, NEAR_DAYS).all()).results;

  let cancelled = 0;
  for (const o of rows) {
    const text = `待付款 → 已取消：${EXPIRE_MARK}（超過保留時間未付款）`;
    const res = await env.DB.batch([
      env.DB.prepare(
        `UPDATE orders SET status = 'cancelled', updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
          WHERE id = ?1 AND status = 'pending' AND bank_last5 IS NULL`
      ).bind(o.id),
      // changes() = 上一句有沒有真的改到（人工同時取消／付款了就是 0，後面都不做）
      env.DB.prepare(
        `INSERT INTO order_events (order_id, actor, kind, text) SELECT ?1, 'system', 'status', ?2 WHERE changes() = 1`
      ).bind(o.id, text),
      env.DB.prepare(
        `UPDATE sessions SET reserved = MAX(0, reserved - COALESCE(
           (SELECT SUM(participants) FROM order_items WHERE order_id = ?1 AND session_id = sessions.id), 0)),
           updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
         WHERE EXISTS (SELECT 1 FROM order_events WHERE order_id = ?1 AND actor = 'system' AND kind = 'status' AND instr(text, ?2) > 0)
           AND id IN (SELECT session_id FROM order_items WHERE order_id = ?1 AND session_id IS NOT NULL)`
      ).bind(o.id, EXPIRE_MARK),
    ]);
    if (res[0] && res[0].meta && res[0].meta.changes === 1) cancelled++;
  }
  return { checked: rows.length, cancelled };
}

// 給客人看的「保留到」：跟上面自動取消的規則一致（出發日減 3 天 <= 下單當天台灣日期 → 24 小時，否則 48 小時）
export function holdUntil(createdAt, travelDate) {
  const created = new Date(/Z$/.test(createdAt) ? createdAt : createdAt.replace(" ", "T") + "Z");
  const day = new Date(created.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
  let near = false;
  if (travelDate) {
    const t = new Date(travelDate + "T00:00:00Z");
    near = new Date(t.getTime() - NEAR_DAYS * 86400e3).toISOString().slice(0, 10) <= day;
  }
  return new Date(created.getTime() + (near ? EXPIRE_HOURS_NEAR : EXPIRE_HOURS) * 3600e3).toISOString().replace(/\.\d{3}Z$/, "Z");
}

