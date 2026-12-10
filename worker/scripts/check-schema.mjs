// 檢查 migrations 能在 SQLite 套用，且關鍵限制有效（訂單編號 GI／LD 開頭、館別一致、email 小寫、名額不得為負）。
// D1 就是 SQLite，所以這裡用 Node 內建的 node:sqlite 先驗一次；部署前由 deploy-worker.yml 執行。
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys = ON;");
for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) {
  db.exec(readFileSync(join(dir, f), "utf8"));
}

let failed = 0;
function ok(name, cond) {
  console.log((cond ? "✓ " : "✗ ") + name);
  if (!cond) failed++;
}
function throws(name, fn) {
  try { fn(); ok(name, false); } catch { ok(name, true); }
}
function passes(name, fn) {
  try { fn(); ok(name, true); } catch (e) { console.log("  " + e.message); ok(name, false); }
}

// D1 限制 LIKE／GLOB 的樣式最長 50 位元組（Node 內建 SQLite 沒有這個限制，所以另外掃「最終 schema」）。
{
  const finalSql = db.prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL").all().map((r) => r.sql).join("\n");
  const long = [...finalSql.matchAll(/\b(?:GLOB|LIKE)\s+'((?:[^']|'')*)'/gi)].filter((m) => Buffer.byteLength(m[1]) > 50);
  ok("最終 schema 的 GLOB／LIKE 樣式都在 D1 的 50 位元組限制內", long.length === 0);
  if (long.length) console.log("  太長：" + long.map((m) => m[1]).join(" | "));
}

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
for (const t of ["orders", "order_items", "sessions", "admin_members", "roles"]) ok("有資料表 " + t, tables.includes(t));

const order = (no, brand) => db.prepare(
  "INSERT INTO orders (order_no, brand, contact_name, contact_email, total_amount) VALUES (?, ?, 'x', 'x@example.com', 100)"
).run(no, brand);

passes("GI 訂單編號（GI20261210-0001）可寫入", () => order("GI20261210-0001", "GI"));
passes("LD 訂單編號（LD20261207-0001）可寫入", () => order("LD20261207-0001", "LD"));
throws("訂單編號重複被擋", () => order("GI20261210-0001", "GI"));
throws("TR 開頭被擋", () => order("TR20261205-0001", "GI"));
throws("GI 編號配 LD 館別被擋", () => order("GI20261210-0002", "LD"));
throws("編號格式錯誤（少流水號）被擋", () => order("GI20261210", "GI"));

throws("後台成員 email 含大寫被擋", () => db.prepare("INSERT INTO admin_members (email, role) VALUES ('A@Example.com', 'viewer')").run());
throws("後台成員角色不存在被擋", () => db.prepare("INSERT INTO admin_members (email, role) VALUES ('a@example.com', 'nobody')").run());
passes("後台成員（小寫 email＋既有角色）可寫入", () => db.prepare("INSERT INTO admin_members (email, role) VALUES ('a@example.com', 'owner')").run());

throws("名額為負被擋", () => db.prepare("INSERT INTO sessions (brand, item_code, title, start_date, capacity) VALUES ('GI','dsd','t','2026-12-20',-1)").run());
passes("梯次可寫入", () => db.prepare("INSERT INTO sessions (brand, item_code, title, start_date, capacity) VALUES ('GI','dsd','體驗潛水','2026-12-20',8)").run());
throws("同館同項目同日重複梯次被擋", () => db.prepare("INSERT INTO sessions (brand, item_code, title, start_date, capacity) VALUES ('GI','dsd','t','2026-12-20',8)").run());

passes("訂單項目可寫入並連到訂單", () => db.prepare(
  "INSERT INTO order_items (order_id, session_id, item_code, item_name, quantity, unit_price, line_total, participants) VALUES (1, 1, 'dsd', '體驗潛水', 2, 2500, 5000, 2)"
).run());
throws("訂單項目連到不存在的訂單被擋", () => db.prepare(
  "INSERT INTO order_items (order_id, item_code, item_name, quantity, unit_price, line_total) VALUES (999, 'dsd', 'x', 1, 1, 1)"
).run());

throws("訂單狀態不在清單內被擋", () => db.prepare("UPDATE orders SET status = 'confirmed' WHERE id = 1").run());
passes("訂單狀態可改成改期申請", () => db.prepare("UPDATE orders SET status = 'reschedule' WHERE id = 1").run());
throws("成員館別限定不在清單內被擋", () => db.prepare("UPDATE admin_members SET brand_scope = 'TR'").run());
throws("訂單處理紀錄連到不存在的訂單被擋", () => db.prepare("INSERT INTO order_events (order_id, kind, text) VALUES (999, 'note', 'x')").run());
const roles = db.prepare("SELECT COUNT(*) AS n FROM roles").get().n;
ok("角色表有預設 4 筆（擁有者／館長／櫃台／檢視者）", roles === 4);
const noMembers = db.prepare("SELECT COUNT(*) AS n FROM admin_members WHERE email <> 'a@example.com'").get().n;
ok("沒有預放任何真實成員", noMembers === 0);

// 0003：公開下單用的欄位與保險絲
passes("orders.details 可寫入 JSON 文字", () => db.prepare("UPDATE orders SET details = '{\"a\":1}' WHERE id = 1").run());
passes("rate_limits 可累計", () => db.prepare("INSERT INTO rate_limits (key, bucket, hits) VALUES ('ip:x', 1, 1) ON CONFLICT(key) DO UPDATE SET hits = hits + 1").run());
passes("保險絲：UPDATE 動到 1 列 → 通過", () => {
  db.prepare("UPDATE sessions SET reserved = reserved WHERE id = 1").run();
  db.prepare("INSERT INTO reserve_guard (ok) SELECT CASE WHEN changes() = 1 THEN 1 END").run();
});
throws("保險絲：UPDATE 沒動到任何一列 → 整句失敗（名額不足時整批回滾）", () => {
  db.prepare("UPDATE sessions SET reserved = reserved WHERE id = -1").run();
  db.prepare("INSERT INTO reserve_guard (ok) SELECT CASE WHEN changes() = 1 THEN 1 END").run();
});
db.exec("DELETE FROM reserve_guard");

if (failed) { console.error("\nschema 檢查失敗：" + failed + " 項"); process.exit(1); }
console.log("\nschema 檢查全部通過");
