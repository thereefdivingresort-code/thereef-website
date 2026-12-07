// 關於頁留言表單＋錨點檢查：node scripts/about-form-test.js <輸出資料夾>
// 手機版也要過：MOBILE=1 node scripts/about-form-test.js …（用 iPhone 13 跑同樣的檢查）
//   1. /about/#contact 直接跳到「聯絡我們」（1440 寬與 1280 寬）；頁尾「聯絡我們」按鈕也跳到這裡
//   2. 全部必填（11/18 Ambre）：少填一項就不送；下拉清單固定高度、可點可用鍵盤選；全部填好、勾同意 → 顯示「線上留言開通中…」
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const PORT = +process.env.PORT || 8766; // 同時跑好幾份檢查時可改 port（例 PORT=8791）
const root = path.join(__dirname, "..", "_site");
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
const out = process.argv[2] || ".";
let fail = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "NG  ") + m); if (!c) fail++; };
(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch();
  for (const w of [1440, 1280]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto("http://localhost:" + PORT + "/about/#contact", { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const top = await page.evaluate(() => {
      const h = [...document.querySelectorAll(".hc-t")].find((e) => e.textContent.trim() === "聯絡我們");
      return h.getBoundingClientRect().top;
    });
    ok(top > 20 && top < 140, `寬 ${w}：打開 /about/#contact，「聯絡我們」標題在畫面上方 ${Math.round(top)}px（沒被擋住）`);
    await page.screenshot({ path: path.join(out, `anchor_${w}.png`) });
    await page.close();
  }
  const page = await browser.newPage(process.env.MOBILE ? { ...require("playwright").devices["iPhone 13"] } : { viewport: { width: 1440, height: 900 } });
  await page.goto("http://localhost:" + PORT + "/about/", { waitUntil: "networkidle" });
  await page.click('.hc-sec-footer a.hc-btn[href="/about/#contact"]');
  await page.waitForTimeout(1200);
  const y = await page.evaluate(() => window.scrollY);
  ok(Math.abs(y - 1250) < 3, `頁尾「聯絡我們」按鈕 → 捲到 y=${Math.round(y)}（錨點 1250）`);
  const msg = page.locator(".hc-formmsg");
  await page.click(".hc-submit");
  await page.waitForTimeout(300);
  ok(await msg.isHidden(), "什麼都沒填就按送出 → 不送、提示必填");
  await page.fill("#contact-form-name", "王小明");
  await page.fill("#contact-form-phone", "0912-345-678");
  await page.fill("#contact-form-message", "想預約 12 月的 OW 考照，兩個人。");
  await page.click('label[for="contact-form-agree"]', { position: { x: 30, y: 8 } });
  ok(await page.isChecked("#contact-form-agree"), "點同意那行字 → 勾選框打勾");
  await page.click(".hc-submit");
  await page.waitForTimeout(300);
  ok(await msg.isHidden(), "沒填 Email → 不送（全部必填）");
  await page.fill("#contact-form-email", "test@example.com");
  await page.click(".hc-submit");
  await page.waitForTimeout(300);
  ok(await msg.isHidden(), "沒選想問的問題 → 不送（全部必填）");
  // 下拉清單：點開 → 固定高度（選項多才在清單裡捲動）→ 點選項。12/07 Ambre：選項改成跟龍洞館一樣（改期／退訂／其他）
  await page.click("#contact-form-plan-btn");
  const list = page.locator("#contact-form-plan-list");
  ok(await list.isVisible(), "點「想問的問題」→ 打開下拉清單");
  const box = await list.evaluate((el) => ({ h: el.getBoundingClientRect().height, sh: el.scrollHeight, ch: el.clientHeight }));
  ok(box.h <= 240 && (box.h >= 240 - 1 ? box.sh > box.ch : box.sh <= box.ch + 1), `清單高度 ${Math.round(box.h)}px（不超過 240；選項多才在清單裡捲動）`);
  await page.screenshot({ path: path.join(out, "dropdown_open.png"), clip: { x: 0, y: 0, width: 1440, height: 900 } });
  await page.click('#contact-form-plan-list li[data-v="改期"]');
  ok((await page.inputValue("#contact-form-plan")) === "改期" && (await page.textContent("#contact-form-plan-btn")).trim() === "改期", "選改期 → 欄位顯示改期、送出的值是改期");
  ok(await list.isHidden(), "選完清單自動收起");
  await page.focus("#contact-form-plan-btn");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  ok((await page.inputValue("#contact-form-plan")) === "退訂", "鍵盤上下＋Enter 也能選（選到退訂）");
  await page.click(".hc-submit");
  await page.waitForTimeout(300);
  ok(await msg.isVisible(), "全部填好、勾同意 → 顯示：" + (await msg.textContent()).trim());
  ok((await page.inputValue("#contact-form-name")) === "王小明", "送出後填的字還在");
  const line = await page.$eval('.hc-sec-contact a.hc-btn', (a) => [a.textContent.trim(), a.getAttribute("href"), a.getAttribute("target")]);
  ok(line[0] === "加 LINE 好友" && /line/.test(line[1]) && line[2] === "_blank", "「加 LINE 好友」按鈕：" + line.join("　"));
  const mail = await page.$eval(".hc-sec-contact a[href^='mailto:']", (a) => a.getAttribute("href"));
  ok(mail === "mailto:thereef.divingresort@gmail.com", "信箱可點：" + mail);
  const opts = await page.$$eval("#contact-form-plan-list li", (os) => os.map((o) => o.textContent));
  ok(opts.join() === "改期,退訂,其他", "想問的問題選項：" + opts.join("、"));
  const ph = await page.getAttribute("#contact-form-plan-btn", "data-ph");
  ok(ph === "請選擇（改期／退訂／其他）", "提示字：" + ph);
  const hrefs = await page.$$eval(".hc-sec-links a", (as) => as.map((a) => a.getAttribute("href")));
  ok(hrefs.join() === "/stay/,/courses/,/trips/", "三欄連結：" + hrefs.join("、"));
  const pv = await page.$eval('label[for="contact-form-agree"] a', (a) => a.getAttribute("href"));
  ok(pv === "/privacy/", "隱私權政策連結：" + pv);
  const tel = await page.$eval(".hc-sec-contact a[href^='tel:']", (a) => a.getAttribute("href"));
  ok(tel === "tel:+886936871525", "電話可點撥號：" + tel);
  await page.evaluate(() => window.scrollTo(0, 2100));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, "form_sent.png"), clip: { x: 0, y: 0, width: 1440, height: 900 } });
  await browser.close();
  server.close();
  console.log(fail ? `有 ${fail} 項不對` : "全部通過");
  process.exit(fail ? 1 : 0);
})();
