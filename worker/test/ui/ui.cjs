// 本機瀏覽器流程測試（不在 npm test 裡，需要 playwright）：起本機 Worker＋本機 D1＋假 Google 金鑰服務，
// 登入後逐頁操作後台並截圖。執行：bash worker/test/ui/run-ui.sh（截圖在 $SHOTS 或系統暫存目錄的 thereef-shots）。
const { spawn } = require("child_process");
const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const { chromium } = require("playwright");

const path = require("path");
const os = require("os");
const WORKER_DIR = path.resolve(__dirname, "../..");
const BASE = "http://127.0.0.1:8799";
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), "thereef-shots");
fs.mkdirSync(SHOTS, { recursive: true });
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const b64u = (b) => Buffer.from(b).toString("base64url");
function idToken(email) {
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k1" }));
  const p = b64u(JSON.stringify({ iss: "https://accounts.google.com", aud: "test-client", sub: "1", email, email_verified: true, exp: Math.floor(Date.now() / 1000) + 600 }));
  return `${h}.${p}.${b64u(crypto.sign("RSA-SHA256", Buffer.from(h + "." + p), privateKey))}`;
}
const results = [];
const check = (name, cond, extra) => { results.push([cond, name]); console.log((cond ? "✓ " : "✗ ") + name + (cond || !extra ? "" : "  → " + extra)); };

(async () => {
  const jwks = http.createServer((q, r) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ keys: [jwk] })); }).listen(8801, "127.0.0.1");
  fs.writeFileSync(WORKER_DIR + "/.dev.vars", "GOOGLE_CLIENT_ID=test-client\nGOOGLE_JWKS_URL=http://127.0.0.1:8801/jwks\nSESSION_SECRET=local-test-secret\nBOOTSTRAP_OWNER_EMAIL=owner@example.com\n");
  const wr = spawn("npx", ["wrangler", "dev", "--local", "--port", "8799"], { cwd: WORKER_DIR, detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: "ignore" });
  const cleanup = () => { try { process.kill(-wr.pid, "SIGKILL"); } catch {} jwks.close(); try { fs.unlinkSync(WORKER_DIR + "/.dev.vars"); } catch {} };
  try {
    for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/health"); if (r.ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    let alerted = false;
    page.on("dialog", async (d) => { if (d.type() === "alert") alerted = true; await d.accept(); });

    // 未登入
    await page.goto(BASE + "/");
    await page.waitForSelector(".login");
    check("未登入顯示登入頁（Client ID 已設定但本機 GSI 腳本不可載入）", (await page.textContent(".login")).includes("綠芙後台"));
    await page.screenshot({ path: SHOTS + "/00-login.png" });

    // 陌生人被擋、擁有者登入
    const hdr = { origin: BASE, "x-requested-with": "thereef-admin" };
    const bad = await page.request.post(BASE + "/api/auth/google", { headers: hdr, data: { credential: idToken("stranger@example.com") } });
    check("陌生 email 登入被擋（403）", bad.status() === 403);
    const good = await page.request.post(BASE + "/api/auth/google", { headers: hdr, data: { credential: idToken("owner@example.com") } });
    check("擁有者登入成功", good.status() === 200);

    await page.goto(BASE + "/#/dash");
    await page.reload();
    await page.waitForSelector(".kpis");
    check("總覽有 4 個 KPI", (await page.locator(".kpi").count()) === 4);
    check("總覽待確認付款=1", (await page.textContent(".kpis")).includes("1 筆"));
    await page.screenshot({ path: SHOTS + "/01-dash.png" });

    await page.goto(BASE + "/#/orders");
    await page.waitForSelector("tr.click");
    check("訂單列表 4 筆", (await page.locator("tr.click").count()) === 4);
    check("XSS：惡意姓名被當成文字顯示", (await page.textContent("tbody")).includes("<img src=x onerror=alert(1)>") && !alerted);
    await page.click('[data-s="req"]');
    await page.waitForFunction(() => document.querySelectorAll("tr.click").length === 2, null, { timeout: 5000 }).catch(() => {});
    check("篩選「改期／退款」= 2 筆", (await page.locator("tr.click").count()) === 2);
    await page.click('[data-s="all"]');
    await page.waitForFunction(() => document.querySelectorAll("tr.click").length === 4);
    await page.screenshot({ path: SHOTS + "/02-orders.png" });

    // 明細＋確認收款
    await page.locator("tr.click", { hasText: "GI20261208-0007" }).click();
    await page.waitForSelector(".timeline");
    await page.screenshot({ path: SHOTS + "/03-detail.png" });
    await page.click('[data-to="paid"]');
    await page.fill("dialog [name=bank_last5]", "12345");
    await page.fill("dialog [name=note]", "對帳完成");
    await page.click('dialog button[type=submit]');
    await page.waitForSelector(".tag.s-paid");
    check("確認收款後狀態變已付款，紀錄有一筆", (await page.textContent(".timeline")).includes("待付款 → 已付款：對帳完成"));
    check("匯款末五碼顯示", (await page.textContent(".kv")).includes("12345"));
    await page.fill('[data-form="note"] [name=text]', "客人晚 1 小時到");
    await page.click('[data-form="note"] button');
    await page.waitForFunction(() => document.querySelector(".timeline").textContent.includes("客人晚 1 小時到"));
    check("加備註", true);

    // 名額
    await page.goto(BASE + "/#/slots");
    await page.waitForSelector("details");
    await page.click("details summary");
    await page.selectOption('[data-form="newslot"] [name=brand]', "GI");
    await page.fill('[data-form="newslot"] [name=start_date]', "2026-12-20");
    await page.fill('[data-form="newslot"] [name=start_time]', "08:30");
    await page.fill('[data-form="newslot"] [name=capacity]', "8");
    await page.click('[data-form="newslot"] button[type=submit]');
    await page.waitForSelector("input.q");
    check("新增梯次後出現在表格", (await page.locator("input.q").count()) === 1);
    await page.fill("input.q", "12");
    check("改額度後「儲存」可按", await page.locator('[data-action="saveslots"]').isEnabled());
    await page.click('[data-action="saveslots"]');
    await page.waitForFunction(() => document.getElementById("view").textContent.includes("再按一次「確認儲存」"), null, { timeout: 5000 }).catch(() => {});
    check("第一次按「儲存」先要求確認", (await page.textContent("#view")).includes("再按一次「確認儲存」"));
    await page.screenshot({ path: SHOTS + "/04-slots-confirm.png" });
    await page.click('[data-action="saveslots"]');
    await page.waitForFunction(() => document.getElementById("flash").textContent.includes("已儲存"));
    check("確認後已儲存，額度=12", (await page.inputValue("input.q")) === "12");
    await page.screenshot({ path: SHOTS + "/05-slots.png" });

    await page.goto(BASE + "/#/prices");
    await page.waitForSelector(".grp");
    check("價格頁有分類列", (await page.locator(".grp").count()) >= 3);
    await page.screenshot({ path: SHOTS + "/06-prices.png" });

    // 價格編輯：預設唯讀 → 編輯 → 儲存草稿（二次確認）→ 試算檢查 → 發布（二次確認）
    check("價格頁預設是唯讀（沒有輸入格）", (await page.locator("input[data-pv]").count()) === 0);
    await page.click('[data-action="peedit"]');
    await page.waitForSelector("input[data-pv]");
    check("按「編輯價格」後出現輸入格", (await page.locator("input[data-pv]").count()) > 40);
    check("還沒改就不能儲存草稿", await page.locator('[data-action="pesave"]').isDisabled());
    const dsd = page.locator('input[data-pv="dsd"][data-pf="price"]');
    await dsd.fill("");
    check("留空時不能儲存草稿", await page.locator('[data-action="pesave"]').isDisabled());
    await dsd.fill("2600");
    check("改了價格後可以儲存草稿", await page.locator('[data-action="pesave"]').isEnabled());
    await page.click('[data-action="pesave"]');
    await page.waitForFunction(() => document.getElementById("view").textContent.includes("再按一次「確認儲存草稿」"), null, { timeout: 5000 }).catch(() => {});
    check("第一次按「儲存草稿」先要求確認並列出改了什麼", (await page.textContent("#view")).includes("NT$ 2,500 → NT$ 2,600"));
    await page.screenshot({ path: SHOTS + "/06b-price-confirm.png" });
    await page.click('[data-action="pesave"]');
    await page.waitForFunction(() => document.getElementById("flash").textContent.includes("已儲存成草稿"), null, { timeout: 5000 });
    check("確認後存成草稿，網站價格沒變", (await page.textContent("#view")).includes("有一份草稿還沒發布") && (await page.textContent("#view")).includes("NT$ 2,500"));
    check("沒檢查前不能發布", await page.locator('[data-action="pepublish"]').isDisabled());
    await page.click('[data-action="pecheck"]');
    await page.waitForFunction(() => document.getElementById("view").textContent.includes("試算檢查通過"), null, { timeout: 5000 });
    check("試算檢查通過後可以發布", await page.locator('[data-action="pepublish"]').isEnabled());
    await page.screenshot({ path: SHOTS + "/06c-price-checked.png" });
    await page.click('[data-action="pepublish"]');
    await page.waitForFunction(() => document.getElementById("view").textContent.includes("再按一次「確認發布到網站」"), null, { timeout: 5000 });
    check("第一次按「發布」先要求確認", true);
    await page.click('[data-action="pepublish"]');
    await page.waitForFunction(() => document.getElementById("flash").textContent.includes("已發布"), null, { timeout: 5000 });
    check("發布後價格頁顯示新價格與同步狀態", (await page.textContent("#view")).includes("NT$ 2,600") && (await page.textContent("#view")).includes("同步中"));
    await page.screenshot({ path: SHOTS + "/06d-price-published.png" });

    await page.goto(BASE + "/#/perm");
    await page.waitForSelector('[data-form="newmember"]', { state: "attached" });
    await page.click("details summary");
    await page.fill('[data-form="newmember"] [name=email]', "Counter@Example.com");
    await page.selectOption('[data-form="newmember"] [name=role]', "counter");
    await page.click('[data-form="newmember"] button[type=submit]');
    await page.waitForFunction(() => document.querySelector("table.stack tbody").textContent.includes("counter@example.com"));
    check("加入成員（email 轉小寫）", true);
    await page.screenshot({ path: SHOTS + "/07-perm.png" });

    // 手機版
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE + "/#/orders");
    await page.waitForSelector("tr.click");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check("手機寬度沒有橫向捲動", !overflow);
    await page.screenshot({ path: SHOTS + "/08-mobile-orders.png" });

    // 登出
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(BASE + "/#/dash");
    await page.waitForSelector('[data-action="logout"]');
    await page.click('[data-action="logout"]');
    await page.waitForSelector(".login");
    const after = await page.request.get(BASE + "/api/orders");
    check("登出後 API 回 401", after.status() === 401);

    check("沒有瀏覽器 console 錯誤", errors.filter((e) => !/accounts\.google\.com|gsi|ERR_|net::|Refused to load|Content Security|401/.test(e)).length === 0, errors.join(" | "));
    await browser.close();
  } catch (e) { console.log("✗ 腳本例外：" + e.message); results.push([false, "exception"]); }
  cleanup();
  process.exit(results.every((r) => r[0]) ? 0 : 1);
})();
