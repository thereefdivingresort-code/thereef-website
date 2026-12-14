// 端到端（瀏覽器 → 真的 Worker 程式碼 → 模擬 D1）：預訂頁填完 → 前往付款 → 送單 → 佔名額。
//   - 把 PAYMENT_LIVE 改成 true 的「複本」來測；真正的網站檔案不動（PAYMENT_LIVE 仍是 false）
//   - 瀏覽器對 /api/public/* 的請求攔下來，直接交給 worker/src/index.js（跟上線同一份程式），資料庫用 node:sqlite 模擬 D1
//   - 另外確認：送審版（PAYMENT_LIVE=false）按「前往付款」不會送出任何訂單
// 先跑 npx eleventy。用法：TMPDIR=<暫存資料夾> node scripts/order-flow-test.js
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path");
const siteRoot = path.join(__dirname, "..", "_site");
const PORT = 8772, ORIGIN = "http://localhost:" + PORT;
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png" };

function serve(root) {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(root, p);
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
}
function liveCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reef-live-"));
  fs.cpSync(siteRoot, dir, { recursive: true });
  for (const f of ["booking.js", "ld-booking.js"]) {
    const p = path.join(dir, "assets", "js", f);
    const s = fs.readFileSync(p, "utf8");
    if (!/PAYMENT_LIVE = false;/.test(s)) throw new Error(f + " 找不到 PAYMENT_LIVE = false");
    fs.writeFileSync(p, s.replace("PAYMENT_LIVE = false;", "PAYMENT_LIVE = true;"));
  }
  return dir;
}

(async () => {
  const { default: worker } = await import(path.join(__dirname, "..", "worker", "src", "index.js"));
  const { makeDb } = await import(path.join(__dirname, "..", "worker", "test", "d1-shim.mjs"));
  const { taipei } = await import(path.join(__dirname, "..", "worker", "src", "http.js"));
  const today = taipei().ymd;
  const d = new Date(today + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 30);
  const DATE = d.toISOString().slice(0, 10);

  const live = liveCopy();
  const liveServer = serve(live), offServer = serve(siteRoot);
  await new Promise((r) => liveServer.listen(PORT, r));
  await new Promise((r) => offServer.listen(PORT + 1, r));
  const browser = await chromium.launch();
  const R = [];
  const ok = (name, cond, got) => R.push({ name, ok: !!cond, got });

  // 每個情境一個新的資料庫＋新的瀏覽器分頁；對 Worker 的請求直接交給 worker.fetch
  async function newCase(port, seed, extraEnv) {
    const { db, raw } = makeDb();
    const env = { DB: db, SESSION_SECRET: "e2e-secret-0123456789", ORDERS_OPEN: "true", ALLOWED_ORIGINS: "http://localhost:" + port, ...(extraEnv || {}) };
    if (seed) seed(raw);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const posts = [], errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.route("**/api/public/**", async (route) => {
      const rq = route.request();
      if (rq.method() === "POST") posts.push(rq.postData());
      const res = await worker.fetch(new Request(rq.url(), { method: rq.method(), headers: { ...rq.headers(), "cf-connecting-ip": "198.51.100." + (1 + Math.floor(Math.random() * 200)) }, body: rq.method() === "POST" ? rq.postData() : undefined }), env);
      const headers = {}; res.headers.forEach((v, k) => { headers[k] = v; });
      await route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
    });
    return { raw, env, ctx, page, posts, errs };
  }
  const seedSession = (brand, item, cap) => (raw) => raw.prepare("INSERT INTO sessions (brand, item_code, title, start_date, capacity) VALUES (?,?,?,?,?)").run(brand, item, "測試梯次", DATE, cap);

  // ---------- 綠島館 ----------
  async function giFill(page, n, port, pathName = "/booking/") {
    await page.goto(`http://localhost:${port}${pathName}`, { waitUntil: "load" });
    await page.evaluate(() => sessionStorage.clear());
    await page.fill('[data-row="dsd"] .ctr input', String(n));
    await page.fill("#bk-date", DATE); await page.dispatchEvent("#bk-date", "change");
    await page.waitForTimeout(400);
    await page.click('.bk-stepview[data-step="1"] [data-go="2"]');
    for (const [k, v] of [["name", "王小明"], ["phone", "0912-345-678"], ["email", "test@example.com"], ["birthday", "1990-01-01"], ["emergencyName", "王媽媽／母親"], ["emergencyPhone", "0922-333-444"]]) await page.fill(`[name="${k}"]`, v);
    if (n >= 2) { await page.click("#add-person"); await page.fill('[name="p2_name"]', "王小華"); await page.fill('[name="p2_birthday"]', "1992-02-02"); }
    await page.click('.bk-stepview[data-step="2"] [data-go="3"]');
    const cbs = page.locator('.bk-stepview[data-step="3"] input[type=checkbox]');
    for (let i = 0; i < 4; i++) await cbs.nth(i).check();
  }
  const giStep = (page) => page.evaluate(() => document.getElementById("bk").dataset.step);

  {
    const c = await newCase(PORT, seedSession("GI", "dsd", 5));
    await giFill(c.page, 2, PORT);
    ok("綠島館：表單裡有 honeypot 欄位且是空的", (await c.page.inputValue('input[name="website"]')) === "", "");
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForFunction(() => document.getElementById("bk").dataset.step === "4", null, { timeout: 4000 }).catch(() => {});
    const o = c.raw.prepare("SELECT * FROM orders").get();
    ok("綠島館：送單成功並進入第 4 步", (await giStep(c.page)) === "4" && !!o, await giStep(c.page));
    ok("綠島館：訂單編號 GI＋台灣日期＋0001、金額 5,000（伺服器算）", o && /^GI\d{8}-0001$/.test(o.order_no) && o.total_amount === 5000 && o.brand === "GI", JSON.stringify(o));
    ok("綠島館：第 4 步顯示訂單編號", o && (await c.page.textContent(".js-order-no")) === o.order_no, await c.page.textContent(".js-order-no"));
    ok("綠島館：名額佔了 2", c.raw.prepare("SELECT reserved FROM sessions").get().reserved === 2, "");
    // W06 ①：B 畫面（刷卡按鈕、保留到、匯款收進「改用銀行匯款或 PayPal」）
    const btxt = (await c.page.textContent(".bk-paybtn")) || "";
    ok("綠島館：第 4 步出現「線上刷卡付款　NT$ 5,000」", btxt.includes("線上刷卡付款") && btxt.includes("NT$ 5,000"), btxt);
    ok("綠島館：顯示保留到（48 小時）", /\d+\/\d+（.）\d\d:\d\d/.test(await c.page.textContent(".bk-payorder")), await c.page.textContent(".bk-payorder"));
    ok("綠島館：匯款／PayPal 收在「改用銀行匯款或 PayPal」裡、預設收起", (await c.page.textContent(".bk-alt > summary")).includes("改用銀行匯款或 PayPal") && !(await c.page.isVisible(".bk-alt .bk-pay")), "");
    // 沒設定 PAYUNi（現在的正式環境）按下去 → C-2 失敗訊息，不會跳走
    await c.page.click(".bk-paybtn");
    await c.page.waitForSelector(".bk-payerr", { timeout: 4000 }).catch(() => {});
    ok("綠島館：PAYUNi 沒設定時按刷卡 → 顯示「付款頁沒有開啟成功」、可再試", ((await c.page.textContent(".bk-online")) || "").includes("沒有開啟成功") && (await c.page.textContent(".bk-paybtn")).includes("再試一次"), await c.page.textContent(".bk-online"));
    const sent = JSON.parse(c.posts[0] || "{}");
    ok("綠島館：送出的內容只有項目代號與數量，沒有金額欄位", sent.lines && sent.lines.every((l) => Object.keys(l).sort().join() === "a,b,id") && !("total" in sent), JSON.stringify(sent.lines));
    ok("綠島館：聯絡人、緊急聯絡人、參加者都有存", o && JSON.parse(o.details).others.length === 1 && o.contact_phone === "0912-345-678" && JSON.parse(o.details).emergency.name.includes("王媽媽"), "");
    // 回上一步再按「前往付款」：同一份內容不會重送
    await c.page.click('.bk-stepview[data-step="4"] [data-go="3"]');
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForTimeout(300);
    ok("綠島館：回上一步再前往付款不會重複下單", c.raw.prepare("SELECT COUNT(*) AS n FROM orders").get().n === 1 && c.posts.filter((p) => p.includes('"lines"')).length === 1, c.posts.length);
    ok("綠島館：沒有 JS 錯誤", c.errs.length === 0, c.errs.join("|"));
    await c.ctx.close();
  }
  {
    // 名額在預訂頁查過之後才被訂光 → 送單時伺服器擋下，留在第 3 步並顯示原因
    const c = await newCase(PORT, seedSession("GI", "dsd", 5));
    await giFill(c.page, 2, PORT);
    c.raw.prepare("UPDATE sessions SET reserved = capacity").run();
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForTimeout(600);
    const m = await c.page.textContent('.bk-pick-msg[data-msg="3"]');
    ok("綠島館：送單時剛好額滿 → 留在第 3 步＋顯示額滿", (await giStep(c.page)) === "3" && m.includes("額滿"), (await giStep(c.page)) + " / " + m);
    ok("綠島館：額滿時沒有建任何訂單", c.raw.prepare("SELECT COUNT(*) AS n FROM orders").get().n === 0, "");
    await c.ctx.close();
  }
  {
    // 送審版：PAYMENT_LIVE=false → 按前往付款只切到第 4 步，完全不送單
    const c = await newCase(PORT + 1, null);
    await giFill(c.page, 2, PORT + 1);
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForTimeout(500);
    ok("送審版（綠島館）：進第 4 步但不送任何訂單", (await giStep(c.page)) === "4" && c.posts.length === 0 && c.raw.prepare("SELECT COUNT(*) AS n FROM orders").get().n === 0, c.posts.length);
    ok("送審版（綠島館）：沒有 honeypot 欄位、仍顯示原本的訂單編號說明", (await c.page.locator('input[name="website"]').count()) === 0 && (await c.page.textContent(".js-order-no")).includes("付款完成後"), "");
    await c.ctx.close();
  }

  {
    // W06 ①：PAYUNi 設定好（測試用假金鑰，不是真的）→ 按刷卡會把 MerID／EncryptInfo／HashInfo POST 到 PAYUNi；付完導回顯示結果
    const PAYUNI = { PAYUNI_MERCHANT_ID: "TESTMER01", PAYUNI_HASH_KEY: "k".repeat(32), PAYUNI_HASH_IV: "v".repeat(16), PAYUNI_API_BASE: "https://payuni.example.test" };
    const c = await newCase(PORT, seedSession("GI", "dsd", 5), PAYUNI);
    let upp = null;
    await c.page.route("https://payuni.example.test/**", async (route) => { upp = { url: route.request().url(), body: route.request().postData() || "" }; await route.fulfill({ status: 200, contentType: "text/html", body: "<p>PAYUNi 測試頁</p>" }); });
    await giFill(c.page, 2, PORT);
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForSelector(".bk-paybtn", { timeout: 4000 });
    const o = c.raw.prepare("SELECT * FROM orders").get();
    await c.page.click(".bk-paybtn");
    await c.page.waitForURL("https://payuni.example.test/**", { timeout: 5000 }).catch(() => {});
    const body = new URLSearchParams(upp ? upp.body : "");
    ok("綠島館：按刷卡 → POST 到 PAYUNi /api/upp，帶 MerID、Version、EncryptInfo、HashInfo", upp && upp.url.endsWith("/api/upp") && body.get("MerID") === "TESTMER01" && body.get("Version") === "1.0" && body.get("EncryptInfo") && body.get("HashInfo"), upp && upp.url);
    ok("綠島館：送到 PAYUNi 的內容沒有卡號、姓名、電話（明文）", upp && !/王小明|0912|test%40example|5000/.test(upp.body), "");
    ok("綠島館：訂單處理紀錄有「建立 PAYUNi 付款單」、狀態還是待付款", c.raw.prepare("SELECT COUNT(*) AS n FROM order_events WHERE text LIKE '%建立 PAYUNi 付款單%'").get().n === 1 && c.raw.prepare("SELECT status FROM orders").get().status === "pending", "");
    // 付款失敗導回（同一個分頁）→ 可以再刷一次
    await c.page.goto(`http://localhost:${PORT}/booking/?pay=fail&order=${o.order_no}`, { waitUntil: "load" });
    const fr = (await c.page.textContent(".bk-payreturn").catch(() => "")) || "";
    ok("綠島館：付款失敗導回 → 顯示「這次付款沒有完成」＋「再刷一次」", fr.includes("這次付款沒有完成") && fr.includes(o.order_no) && fr.includes("再刷一次"), fr);
    ok("綠島館：導回後網址的 ?pay= 被清掉", !(c.page.url().includes("pay=")), c.page.url());
    await c.page.goto(`http://localhost:${PORT}/booking/?pay=ok&order=${o.order_no}`, { waitUntil: "load" });
    const okr = (await c.page.textContent(".bk-payreturn").catch(() => "")) || "";
    ok("綠島館：付款成功導回 → 顯示「付款成功，預訂完成！」和訂單編號", okr.includes("付款成功") && okr.includes(o.order_no), okr);
    ok("綠島館：導回頁不會自己改訂單（以 PAYUNi 通知為準）", c.raw.prepare("SELECT status FROM orders").get().status === "pending", "");
    ok("綠島館（刷卡）：沒有 JS 錯誤", c.errs.length === 0, c.errs.join("|"));
    await c.ctx.close();
  }
  {
    // 訂單已逾時被取消 → 按刷卡顯示 C-3「已超過保留時間」，按鈕收起
    const PAYUNI = { PAYUNI_MERCHANT_ID: "TESTMER01", PAYUNI_HASH_KEY: "k".repeat(32), PAYUNI_HASH_IV: "v".repeat(16), PAYUNI_API_BASE: "https://payuni.example.test" };
    const c = await newCase(PORT, seedSession("GI", "dsd", 5), PAYUNI);
    await giFill(c.page, 2, PORT);
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForSelector(".bk-paybtn", { timeout: 4000 });
    c.raw.prepare("UPDATE orders SET status = 'cancelled'").run();
    await c.page.click(".bk-paybtn");
    await c.page.waitForSelector(".bk-payerr", { timeout: 4000 }).catch(() => {});
    ok("綠島館：訂單已取消時按刷卡 → 「可能已經付款，請查看確認信」、按鈕收起", ((await c.page.textContent(".bk-online")) || "").includes("可能已經付款") && !(await c.page.isVisible(".bk-paybtn")), (await c.page.textContent(".bk-online")) + " / visible=" + (await c.page.isVisible(".bk-paybtn")));
    await c.ctx.close();
  }
  {
    // 英文版：B 畫面英文、沒有中文
    const c = await newCase(PORT, seedSession("GI", "dsd", 5));
    await giFill(c.page, 2, PORT, "/en/booking/");
    await c.page.click('.bk-stepview[data-step="3"] [data-go="4"]');
    await c.page.waitForSelector(".bk-paybtn", { timeout: 4000 }).catch(() => {});
    const t = (await c.page.textContent(".bk-online").catch(() => "")) || "";
    ok("英文版：第 4 步出現「Pay by card　NT$ 5,000」、保留到用英文", t.includes("Pay by card") && t.includes("NT$ 5,000") && t.includes("Taiwan time") && !/[\u4e00-\u9fff]/.test(t), t.slice(0, 200));
    await c.ctx.close();
  }

  // ---------- 龍洞館 ----------
  const P = ".hc-page-ld_booking", DATEI = P + ' [data-id="LBt2SPPPS4mbzKfT"] input[type=date]';
  async function ldFill(page, port) {
    await page.goto(`http://localhost:${port}/longdong/booking/`, { waitUntil: "load" });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: "load" });
    await page.click(P + ' [data-id="LBBYB51YZpJMPTxS"] .ldb-step[data-d="1"]');
    await page.click(P + ' [data-id="LBBYB51YZpJMPTxS"] .ldb-step[data-d="1"]'); // 體驗潛水 2 人
    await page.selectOption(P + ' [data-id="LBMfDVJgtkzHzZnN"] select', "aow");
    await page.click(P + ' [data-id="LBPd0vJXdJk5Z3HZ"] .ldb-step[data-d="1"]'); // AOW 1 人
    await page.fill(DATEI, DATE); await page.dispatchEvent(DATEI, "input");
    await page.waitForTimeout(400);
    await page.click(P + ' .hc-btn[data-id="LBjsvv9lj01YtXR8"]');
    for (const [k, v] of [["name", "王小明"], ["phone", "0912-345-678"], ["email", "test@example.com"], ["birthday", "1990-01-01"], ["emergencyName", "王媽媽／母親"], ["emergencyPhone", "0922-333-444"]]) await page.fill(`.ldb-flow [name="${k}"]`, v);
    await page.click("#ldb-add-person");
    await page.fill('.ldb-flow [name="p2_name"]', "王小華"); await page.fill('.ldb-flow [name="p2_birthday"]', "1992-02-02");
    await page.click('.ldb-flow .bk-stepview[data-step="2"] .bk-next');
    const cbs = page.locator('.ldb-flow .bk-stepview[data-step="3"] input[type=checkbox]');
    for (let i = 0; i < 4; i++) await cbs.nth(i).check();
  }
  const ldStep = (page) => page.evaluate(() => document.querySelector(".hc-page-ld_booking").dataset.ldstep);
  {
    const c = await newCase(PORT, seedSession("LD", "dsd", 4));
    await ldFill(c.page, PORT);
    await c.page.click('.ldb-flow .bk-stepview[data-step="3"] .bk-next');
    await c.page.waitForFunction(() => document.querySelector(".hc-page-ld_booking").dataset.ldstep === "4", null, { timeout: 4000 }).catch(() => {});
    const o = c.raw.prepare("SELECT * FROM orders").get();
    ok("龍洞館：送單成功並進入第 4 步", (await ldStep(c.page)) === "4" && !!o, await ldStep(c.page));
    ok("龍洞館：訂單編號 LD 開頭、金額 20,000（體驗潛水 2×2,500＋AOW 15,000）", o && /^LD\d{8}-0001$/.test(o.order_no) && o.brand === "LD" && o.total_amount === 20000, JSON.stringify(o));
    ok("龍洞館：第 4 步顯示訂單編號", o && (await c.page.textContent(".js-order-no")) === o.order_no, await c.page.textContent(".js-order-no"));
    ok("龍洞館：體驗潛水梯次佔了 2", c.raw.prepare("SELECT reserved FROM sessions").get().reserved === 2, "");
    const lt = (await c.page.textContent(".ldb-flow .bk-online").catch(() => "")) || "";
    ok("龍洞館：第 4 步出現「龍洞館訂單已成立」＋「線上刷卡付款　NT$ 20,000」", lt.includes("龍洞館訂單已成立") && lt.includes("線上刷卡付款") && lt.includes("NT$ 20,000"), lt.slice(0, 120));
    ok("龍洞館：匯款說明（備註寫龍洞館＋姓名＋日期）收在「改用銀行匯款或 PayPal」裡", ((await c.page.textContent(".ldb-flow .bk-alt").catch(() => "")) || "").includes("龍洞館＋姓名＋出發日期"), "");
    ok("龍洞館：沒有 JS 錯誤", c.errs.length === 0, c.errs.join("|"));
    await c.ctx.close();
  }
  {
    const c = await newCase(PORT, seedSession("LD", "dsd", 4));
    await ldFill(c.page, PORT);
    c.raw.prepare("UPDATE sessions SET reserved = capacity").run();
    await c.page.click('.ldb-flow .bk-stepview[data-step="3"] .bk-next');
    await c.page.waitForTimeout(600);
    const m = await c.page.textContent('.ldb-flow .bk-pick-msg[data-msg="3"]');
    ok("龍洞館：送單時剛好額滿 → 留在第 3 步＋顯示額滿", (await ldStep(c.page)) === "3" && m.includes("額滿"), (await ldStep(c.page)) + " / " + m);
    await c.ctx.close();
  }
  {
    const c = await newCase(PORT + 1, null);
    await ldFill(c.page, PORT + 1);
    await c.page.click('.ldb-flow .bk-stepview[data-step="3"] .bk-next');
    await c.page.waitForTimeout(500);
    ok("送審版（龍洞館）：進第 4 步但不送任何訂單", (await ldStep(c.page)) === "4" && c.posts.length === 0 && c.raw.prepare("SELECT COUNT(*) AS n FROM orders").get().n === 0, c.posts.length);
    await c.ctx.close();
  }

  // ---------- 龍洞館價格一致性：頁面自己算的合計 ＝ 伺服器用 pricing.js＋prices.json 算的（ld-booking.js 的價格不能跟 prices.json 脫節） ----------
  {
    const c = await newCase(PORT + 1, null);
    const combos = [
      { exp: 3 }, { fun: { type: "shore", n: 1, dives: 1 } }, { fun: { type: "shore", n: 2, dives: 3 } }, { fun: { type: "shore", n: 3, dives: 2 } },
      { fun: { type: "shore", n: 6, dives: 4 } }, { fun: { type: "boat", n: 4, dives: 1 } }, { fun: { type: "boat", n: 2, dives: 1 } },
      { padi: { v: "ow", n: 2 } }, { padi: { v: "aow", n: 1 } }, { padi: { v: "owaow", n: 2 } },
      { adv: { v: "review", n: 1 } }, { adv: { v: "ean", n: 2 } }, { adv: { v: "efr", n: 3 } }, { adv: { v: "rescue", n: 1 } }, { adv: { v: "dm", n: 1 } },
      { gear: { light: { on: true, full: true, qty: 2, days: 3 } } },
      { gear: { heavy: { on: true, full: false, qty: 2, days: 2 }, set: { on: true, full: true, qty: 1, days: 2 } } },
      { gear: { computer: { on: true, full: false, qty: 3, days: 1 }, set: { on: true, full: false, qty: 2, days: 1 } } },
      { exp: 2, fun: { type: "boat", n: 3, dives: 1 }, padi: { v: "owaow", n: 1 }, adv: { v: "dm", n: 1 }, gear: { heavy: { on: true, full: true, qty: 1, days: 1 }, computer: { on: true, full: true, qty: 2, days: 2 } } },
    ];
    await c.page.goto(`http://localhost:${PORT + 1}/longdong/booking/`, { waitUntil: "load" });
    let mism = [];
    for (const [i, st] of combos.entries()) {
      const r = await c.page.evaluate((st) => {
        const base = { v: 1, date: "2026-12-20", exp: 0, fun: { type: "shore", n: 0, dives: 1 }, padi: { v: "ow", n: 0 }, adv: { v: "ean", n: 0 }, gear: {} };
        const state = Object.assign(base, st);
        sessionStorage.setItem("ldBookingStep1", JSON.stringify(state));
        return null;
      }, st);
      await c.page.reload({ waitUntil: "load" });
      const out = await c.page.evaluate(() => {
        const o = window.__reefOrder, P = window.ReefPricing;
        const items = P.index(JSON.parse(document.getElementById("price-data").textContent));
        const server = o.lines.reduce((s, l) => s + P.calc(items[l.id], l.a, l.b), 0);
        return { page: o.total, server, lines: o.lines.length };
      });
      if (out.page !== out.server || out.lines === 0) mism.push(i + ":" + JSON.stringify(out) + JSON.stringify(st));
    }
    ok("龍洞館價格一致：" + combos.length + " 種組合，頁面合計都等於 pricing.js＋prices.json 的結果", mism.length === 0, mism.join(" | "));
    await c.ctx.close();
  }

  const bad = R.filter((r) => !r.ok);
  R.forEach((r) => console.log(r.ok ? "✓" : "✗", r.name, r.ok ? "" : r.got));
  console.log(bad.length ? bad.length + " 項不通過" : "全部 " + R.length + " 項通過");
  await browser.close(); liveServer.close(); offServer.close();
  process.exit(bad.length ? 1 : 0);
})();
