// 測試用：用 Node 內建 SQLite 模擬 Cloudflare D1 的 prepare/bind/first/all/run/batch。
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

export function makeDb() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON;");
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) raw.exec(readFileSync(join(dir, f), "utf8"));
  const stmt = (sql) => ({
    _p: [],
    bind(...p) { this._p = p; return this; },
    async first() { return raw.prepare(sql).get(...this._p) ?? null; },
    async all() { return { results: raw.prepare(sql).all(...this._p) }; },
    async run() {
      const r = raw.prepare(sql).run(...this._p);
      return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } };
    },
  });
  // D1 一次只處理一個 batch（單寫入者）；這裡用佇列模擬，並行下單的測試才跟雲端行為一致
  let queue = Promise.resolve();
  const db = {
    prepare: stmt,
    batch(stmts) {
      const job = queue.then(async () => {
        raw.exec("BEGIN");
        try {
          const out = [];
          for (const s of stmts) out.push(await s.run());
          raw.exec("COMMIT");
          return out;
        } catch (e) {
          raw.exec("ROLLBACK");
          throw e;
        }
      });
      queue = job.catch(() => {});
      return job;
    },
  };
  return { db, raw };
}
