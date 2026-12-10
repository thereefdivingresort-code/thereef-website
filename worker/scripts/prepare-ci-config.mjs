// 部署用：確認 D1 資料庫 thereef-db 存在（沒有就建立），把它的 id 寫進 wrangler.generated.jsonc。
// 需要環境變數 CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID（由 GitHub Actions secrets 提供，這支程式不讀取、不印出它們的值）。
// D1 資料庫 id 不是機密，會印在 log 方便對照。
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DB_NAME = "thereef-db";
const PLACEHOLDER = "00000000-0000-0000-0000-000000000000";

function wrangler(args) {
  return execFileSync("npx", ["wrangler", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

function findDb() {
  const out = wrangler(["d1", "list", "--json"]);
  const list = JSON.parse(out.slice(out.indexOf("[")));
  return list.find((d) => d.name === DB_NAME);
}

let db = findDb();
if (db) {
  console.log(`D1 ${DB_NAME} 已存在：${db.uuid}`);
} else {
  console.log(`D1 ${DB_NAME} 不存在，建立中…`);
  wrangler(["d1", "create", DB_NAME]);
  db = findDb();
  if (!db) throw new Error(`建立後仍找不到 D1 ${DB_NAME}`);
  console.log(`D1 ${DB_NAME} 已建立：${db.uuid}`);
}

const cfg = readFileSync(join(root, "wrangler.jsonc"), "utf8");
if (!cfg.includes(PLACEHOLDER)) throw new Error("wrangler.jsonc 找不到 database_id 佔位值");
writeFileSync(join(root, "wrangler.generated.jsonc"), cfg.replace(PLACEHOLDER, db.uuid));
console.log("已產生 wrangler.generated.jsonc（不會 commit）");
