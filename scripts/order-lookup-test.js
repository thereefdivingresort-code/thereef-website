// 端到端：訂單查詢頁（/order/、/en/order/、/longdong/order/）→ 真的 Worker 程式碼 → 模擬 D1。
// 先跑 npx eleventy。用法：node scripts/order-lookup-test.js [截圖資料夾]
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const siteRoot = path.join(__dirname, "..", "_site");
const PORT = 8773, ORIGIN = "http://localhost:" + PORT;
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon" };
const shots = process.argv[2];

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(siteRoot, p);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  const { default: worker } = await import(path.join(__dirname, "..", "worker", "src", "index.js"));
  const { makeDb } = await import(path.join(__dirname, "..", "worker", "test", "d1-shim.mjs"));
  const { db, raw } = makeDb();
  const ins = (no, status, phone) => raw.prepare(`INSERT INTO orders (order_no, brand, status, travel_date, contact_name, contact_email, contact_phone, lang, total_amount, pax)
    VALUES (?, ?, ?, '2027-01-20', '測試', 't@t.com', ?, 'zh', 5000, 2)`).run(no, no.slice(0, 2), status, phone);
  ins("GI20261210-0001", "pending", "0912-345-678");
  ins("GI20261210-0002", "refund_req", "0912-345-678");
  ins("LD20261207-0001", "paid", "+886 922 333 444");
  ins("GI20261210-0003", "cancelled", "0912-345-678");
  const env = { DB: db, SESSION_SECRET: "x".repeat(24), ORDERS_OPEN: "false", ALLOWED_ORIGINS: ORIGIN };

  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const seen = [];
  await page.route("**/api/public/**", async (route) => {
    const req = route.request();
    seen.push({ url: req.url(), body: req.postData() || "" });
    const r = await worker.fetch(new Request("https://api.test" + new URL(req.url()).pathname, {
      method: req.method(), headers: { ...req.headers(), origin: ORIGIN, "cf-connecting-ip": "10.0.0." + seen.length }, body: req.method() === "POST" ? req.postData() : undefined,
    }), env);
    await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
  });

  let fail = 0;
  const check = (ok, label) => { console.log((ok ? "✓ " : "✗ ") + label); if (!ok) fail++; };
  async function run(url, no, p4) {
    await page.goto(ORIGIN + url);
    await page.fill("#ol-no", no);
    await page.fill("#ol-p4", p4);
    await page.click(".ol-btn");
    await page.waitForFunction(() => !document.getElementById("ol-result").hidden || !document.getElementById("ol-msg").hidden);
    return { badge: await page.textContent("#ol-badge"), msg: (await page.isVisible("#ol-msg")) ? await page.textContent("#ol-msg") : "", url: page.url() };
  }
  const snap = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name + ".png"), fullPage: true }); };

  let r = await run("/order/", "gi20261210-0001", "5678");
  check(r.badge === "待付款", "綠島中文：待付款"); await snap("1-zh-pending");
  check(!r.url.includes("5678") && seen.every((s) => !s.url.includes("5678")), "電話末 4 碼不在網址裡");
  check(await page.inputValue("#ol-p4") === "", "查完清掉末 4 碼");
  r = await run("/order/", "GI20261210-0002", "5678");
  check(r.badge === "已付款（退款處理中）", "退款申請 → 已付款（退款處理中）");
  r = await run("/order/", "GI20261210-0003", "5678");
  check(r.badge === "已取消", "已取消"); await snap("2-zh-cancelled");
  r = await run("/order/", "GI20261210-0001", "0000");
  check(r.msg.includes("查不到"), "末 4 碼錯 → 查不到"); await snap("3-zh-notfound");
  r = await run("/longdong/order/", "LD 202612070001", "3444");
  check(r.badge === "已付款", "龍洞館：已付款"); await snap("4-ld-paid");
  r = await run("/en/order/", "GI20261210-0001", "5678");
  check(r.badge === "Awaiting payment", "英文：Awaiting payment"); await snap("5-en-pending");
  await page.goto(ORIGIN + "/order/?no=GI20261210-0001");
  check(await page.inputValue("#ol-no") === "GI20261210-0001", "網址 ?no= 預填訂單編號");
  const html = fs.readFileSync(path.join(siteRoot, "order", "index.html"), "utf8");
  check(/<meta name="robots" content="noindex, nofollow">/.test(html), "noindex（上線前不讓搜尋引擎收錄）");

  await browser.close();
  server.close();
  console.log(fail ? `訂單查詢頁：${fail} 項沒過` : "訂單查詢頁：全部通過");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
