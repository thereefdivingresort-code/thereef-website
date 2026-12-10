#!/usr/bin/env node
// 把後台「發布」的價格寫進網站的 prices.json（由 .github/workflows/sync-prices.yml 定時執行）。
// 用法：node scripts/sync-prices.js <published.json> [commit訊息輸出檔]
//   published.json＝GET /api/public/prices-published 的內容。
// 做的事：套用改價規則（pricing-edit.js，同後台）→ 有變動才改 prices.json，並把驗算表 price-tests.json 中
//   「價格有改的項目」的預期值一起更新（沒改的項目維持原預期值，所以計價程式寫壞還是會被 npm test 抓到）。
// 結束碼：0＝完成（有沒有變動看輸出的 changed=true/false）；1＝發布的內容不合規則（不會改任何檔案）。
const fs = require("fs");
const path = require("path");
const P = require("../src/assets/js/pricing.js");
const E = require("../src/assets/js/pricing-edit.js");

const DATA = path.join(__dirname, "..", "src", "_data");
const pricesPath = path.join(DATA, "prices.json");
const testsPath = path.join(DATA, "price-tests.json");
const out = (k, v) => { console.log(`${k}=${v}`); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };

const pub = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (!pub || pub.version == null) { console.log("後台還沒有發布過價格，不用同步。"); out("changed", "false"); process.exit(0); }

const prices = JSON.parse(fs.readFileSync(pricesPath, "utf8"));
const tests = JSON.parse(fs.readFileSync(testsPath, "utf8"));
const known = E.itemsOf(prices);
const items = {};
for (const [id, v] of Object.entries(pub.items || {})) if (known[id]) items[id] = v; // 網站已移除的項目直接略過

const { map, errors } = E.normalize(prices, items);
if (errors.length) { console.error("發布的價格不合規則，不同步：\n- " + errors.join("\n- ")); process.exit(1); }
if (!Object.keys(map).length) { console.log(`第 ${pub.version} 版價格跟網站目前一樣，不用同步。`); out("changed", "false"); process.exit(0); }

const changes = E.changesOf(prices, map);
const next = E.applyMap(prices, map);
const stamp = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
next["_同步時間"] = stamp;
next["_說明"] = "唯一價目表。價格可在後台「價格與課程」直接改（草稿 → 試算檢查 → 發布），發布後由 scripts/sync-prices.js 定時同步進來；npm test 用 price-tests.json 檢查，有一題不對就不會上線。Google Sheet 主檔已不是改價入口，要用的話請自己對照。";
const nextTests = E.rebaseTests(tests, prices, next, P);

fs.writeFileSync(pricesPath, JSON.stringify(next, null, 1));
fs.writeFileSync(testsPath, JSON.stringify(nextTests, null, 1));

const nf = (n) => Number(n).toLocaleString("en-US");
const lines = changes.map((c) => `- ${c.name}（${c.label}）：${nf(c.old)} → ${nf(c.new)}`);
const msg = `價格：同步後台第 ${pub.version} 版（${changes.length} 處）\n\n${lines.join("\n")}\n`;
console.log(msg);
if (process.argv[3]) fs.writeFileSync(process.argv[3], msg);
out("changed", "true");
