// 龍洞館 預訂第 1→4 步流程檢查（Playwright，比照 scripts/booking-flow-test.js）：每一步沒填好不能往下、
// 第 3 步訂單內容有「館別：龍洞館」和 LD 開頭的訂單編號格式、合計一路一樣、AOW（15,000）算進合計、第 4 步匯款／PayPal 同綠島館（site.json）、上一步資料還在、沒有橫向捲動。
//   node scripts/ld-booking-flow-test.js <截圖資料夾>          （電腦版 1440×900）
//   MOBILE=1 node scripts/ld-booking-flow-test.js <截圖資料夾> （iPhone 13）
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "_site");
const out = process.argv[2] || ".";
const tag = process.env.MOBILE ? "mobile" : "1440";
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png" }[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => server.listen(8769, r));
  const browser = await chromium.launch();
  const opts = process.env.MOBILE ? { ...devices["iPhone 13"] } : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext({ ...opts, reducedMotion: "reduce" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:8769" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  const R = [];
  const ok = (name, cond, got) => { R.push({ name, ok: !!cond, got }); };
  const P = ".hc-page-ld_booking";
  const step = () => page.evaluate(() => document.querySelector(".hc-page-ld_booking").dataset.ldstep);
  const vis = (n) => page.isVisible('.ldb-flow .bk-stepview[data-step="' + n + '"]');
  const msg = (n) => n === 1 ? page.textContent(".ldb-notice-bar") : page.textContent('.ldb-flow .bk-pick-msg[data-msg="' + n + '"]');
  const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const nextBtn = (n) => page.click('.ldb-flow .bk-stepview[data-step="' + n + '"] .bk-next');
  const ctr = (id, d) => page.click(P + ' [data-id="' + id + '"] .ldb-step[data-d="' + d + '"]');
  const shot = (name) => page.screenshot({ path: path.join(out, `${tag}_${name}.png`), fullPage: true });

  await page.goto("http://localhost:8769/longdong/booking/", { waitUntil: "networkidle" });
  await page.evaluate(() => sessionStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  ok("一打開是第 1 步", (await step()) === "1" && !(await page.isVisible(".ldb-flow")), await step());

  // 第 1 步
  await page.click(P + ' .hc-btn[data-id="LBjsvv9lj01YtXR8"]');
  ok("沒選項目按下一步 → 留在第 1 步＋提醒", (await step()) === "1" && (await msg(1)).includes("至少選一個"), await msg(1));
  await ctr("LBBYB51YZpJMPTxS", 1); await ctr("LBBYB51YZpJMPTxS", 1);          // 體驗潛水 2 人 = 5,000
  await page.selectOption(P + ' [data-id="LBMfDVJgtkzHzZnN"] select', "aow"); // AOW 15,000 × 1
  await ctr("LBPd0vJXdJk5Z3HZ", 1);
  await page.selectOption(P + ' [data-id="LBZBMSF6yVCfg1c0"] select', "efr"); // EFR 4,500 × 1
  await ctr("LBl6rsWJsJPLHC9p", 1);
  await page.click(P + ' .hc-btn[data-id="LBjsvv9lj01YtXR8"]');
  ok("沒選出發日期 → 留在第 1 步＋提醒", (await step()) === "1" && (await msg(1)).includes("出發日期"), await msg(1));
  await page.fill(P + ' [data-id="LBt2SPPPS4mbzKfT"] input[type=date]', "2026-12-20");
  await page.dispatchEvent(P + ' [data-id="LBt2SPPPS4mbzKfT"] input[type=date]', "input");
  const bar1 = (await page.textContent(P + ' [data-id="LB2xWYLxbPY8ppq5"]')).replace(/^合計\s*/, "");
  ok("第 1 步合計＝24,500（AOW 15,000 算進去、沒有待確認）", bar1 === "NT$ 24,500", bar1);
  const padiOpts = await page.$$eval(P + ' [data-id="LBMfDVJgtkzHzZnN"] option', (o) => o.map((x) => x.textContent));
  ok("③ 下拉：OW／AOW 15,000、OW＋AOW 30,000，沒有待確認", padiOpts.join("|") === "OW 初級考照（2 天）　15,000／人|AOW 進階考照（2 天）　15,000／人|OW＋AOW 聯報　30,000／人", padiOpts.join("|"));
  ok("③ 單價、小計：AOW 15,000", (await page.textContent(P + ' [data-id="LBvh048klMhWhPC8"]')) === "15,000／人" && (await page.textContent(P + ' [data-id="LBQLCKYMQ2lYdLdH"]')) === "15,000", "");
  await page.selectOption(P + ' [data-id="LBMfDVJgtkzHzZnN"] select', "owaow");
  const barOw = (await page.textContent(P + ' [data-id="LB2xWYLxbPY8ppq5"]')).replace(/^合計\s*/, "");
  ok("OW＋AOW 30,000 算進合計（39,500）", barOw === "NT$ 39,500", barOw);
  await page.selectOption(P + ' [data-id="LBMfDVJgtkzHzZnN"] select', "aow");
  ok("頁面上沒有「待確認」", !(await page.textContent(P)).includes("待確認"), "");
  await shot("step1");

  await page.click(P + ' .hc-btn[data-id="LBVVHZh5JmbGnrw8"]');
  ok("按右側摘要「下一步：填資料」→ 第 2 步", (await step()) === "2" && (await vis(2)), await step());
  ok("網址 #step-2", page.url().endsWith("#step-2"), page.url());
  ok("第 1 步卡片收起來", !(await page.isVisible(P + ' [data-id="LBgHdmCC8rjJrqyB"]')), "");
  ok("步驟標籤出現、第 2 步亮", (await page.isVisible(".ldb-stepnav")) && (await page.textContent(".ldb-stepnav li.is-on")).includes("填資料"), "");
  ok("標題小字變第 2 步", (await page.textContent(P + ' [data-id="LBzXpDnyHzjnLP2q"]')).includes("第 2 步：填資料"), "");
  ok("第 2 步合計跟第 1 步一樣", (await page.textContent('.ldb-flow .bk-stepview[data-step="2"] .js-total')) === bar1, bar1);
  ok("右側摘要按鈕變「下一步：確認條款」", (await page.textContent(P + ' .hc-btn[data-id="LBVVHZh5JmbGnrw8"]')) === "下一步：確認條款", "");
  ok("第 2 步沒有橫向捲動", await noHScroll(), "");
  await shot("step2");

  await nextBtn(2);
  ok("第 2 步沒填 → 留在第 2 步＋提醒", (await step()) === "2" && (await msg(2)).includes("沒填好"), await msg(2));
  for (const [n, v] of [["name", "王小明"], ["phone", "0912-345-678"], ["email", "bad-email"], ["birthday", "1990-01-01"], ["emergencyName", "王媽媽／母親"], ["emergencyPhone", "0922-333-444"]]) await page.fill('.ldb-flow [name="' + n + '"]', v);
  await nextBtn(2);
  ok("Email 格式錯 → 留在第 2 步", (await step()) === "2", await step());
  await page.fill('.ldb-flow [name="email"]', "test@example.com");
  await page.click("#ldb-add-person");
  await nextBtn(2);
  ok("新增參加者沒填 → 留在第 2 步", (await step()) === "2", await step());
  await page.fill('.ldb-flow [name="p2_name"]', "王小華"); await page.fill('.ldb-flow [name="p2_birthday"]', "1992-02-02");
  await shot("step2_filled");
  await nextBtn(2);
  ok("填好 → 第 3 步", (await step()) === "3", await step());

  const rv = await page.textContent("#ldb-review");
  ok("第 3 步：館別 龍洞館", /館別\s*龍洞館/.test(rv), rv.slice(0, 40));
  ok("第 3 步：訂單編號 LD 格式（LDyyyymmdd-nnnn）", /LD 開頭（例：LD\d{8}-\d{4}）/.test(rv), (rv.match(/LD\d{8}-\d{4}/) || [""])[0]);
  ok("第 3 步：出發日期、聯絡人、2 位參加者", rv.includes("2026 / 12 / 20") && rv.includes("王小明") && rv.includes("2 位（王小明、王小華）"), "");
  ok("第 3 步：AOW 1 人 NT$ 15,000、沒有待確認／另外報價", rv.includes("AOW 進階考照（2 天） 1 人NT$ 15,000") && !rv.includes("待確認") && !rv.includes("另外報價"), "");
  ok("第 3 步：合計 NT$ 24,500", rv.includes("NT$ 24,500"), "");
  ok("第 3 步沒有橫向捲動", await noHScroll(), "");
  await shot("step3");

  await nextBtn(3);
  ok("沒勾條款 → 留在第 3 步＋提醒", (await step()) === "3" && (await msg(3)).includes("四個都要勾"), await msg(3));
  const cbs = page.locator('.ldb-flow .bk-stepview[data-step="3"] input[type=checkbox]');
  for (let i = 0; i < 3; i++) await cbs.nth(i).check();
  await nextBtn(3);
  ok("只勾 3 個 → 留在第 3 步", (await step()) === "3", await step());
  const hrefs = await page.$$eval('.ldb-flow .bk-stepview[data-step="3"] a', (a) => a.map((x) => x.getAttribute("href")));
  ok("條款連到龍洞館的三個條款頁", hrefs.join() === "/longdong/terms/,/longdong/privacy/,/longdong/refund/", hrefs.join());
  await cbs.nth(3).check();
  await nextBtn(3);
  ok("四個都勾 → 第 4 步", (await step()) === "4", await step());
  const s4 = await page.textContent('.ldb-flow .bk-stepview[data-step="4"]');
  ok("第 4 步：線上付款開通中、先＋LINE 確認名額", s4.includes("開通中") && s4.includes("確認名額後再付款"), "");
  const pay = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "src", "_data", "site.json"), "utf8")).payment;
  const payTxt = await page.textContent('.ldb-flow .bk-stepview[data-step="4"] .bk-pay');
  const want = [pay.domestic.bank, pay.domestic.account, pay.domestic.name, pay.intl.bank, pay.intl.address, pay.intl.account, pay.intl.swift, pay.intl.name, pay.paypal.account, pay.paypal.noteZh];
  ok("第 4 步：匯款／PayPal 跟綠島館（site.json payment）一樣", want.every((w) => payTxt.includes(w)), want.filter((w) => !payTxt.includes(w)).join(" / "));
  ok("第 4 步：龍洞館備註（龍洞館＋姓名＋出發日期、付款後傳 LINE）", (await page.textContent(".ldb-flow .ldb-paynote")).includes("龍洞館＋姓名＋出發日期") && s4.includes("付款後傳 LINE"), "");
  ok("第 4 步：舊的「付款方式會在 LINE 上告訴你」拿掉", !s4.includes("LINE 上告訴你") && !s4.includes("在 LINE 告訴你"), "");
  ok("第 4 步：LINE／電話／Email", (await page.getAttribute('.ldb-flow .bk-paymsg a.bk-hl', "href")) === "https://line.me/R/ti/p/@011adpiv" && s4.includes("0936-871-525") && s4.includes("thereef.divingresort@gmail.com"), "");
  ok("第 4 步：館別 龍洞館＋LD 訂單編號格式", s4.includes("館別　龍洞館") && /LD\d{8}-\d{4}/.test(s4), "");
  ok("右側摘要按鈕在第 4 步收起來", !(await page.isVisible(P + ' .hc-btn[data-id="LBVVHZh5JmbGnrw8"]')), "");
  await page.click('.ldb-flow [data-copy="order"]');
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
  ok("複製訂單內容：有館別、日期、聯絡人、項目、合計", clip.includes("館別：龍洞館") && clip.includes("LD 開頭") && clip.includes("2026 / 12 / 20") && clip.includes("王小華") && clip.includes("合計：NT$ 24,500") && !clip.includes("待確認"), clip.split("\n").slice(0, 3).join(" / "));
  ok("第 4 步沒有橫向捲動", await noHScroll(), "");
  if (!process.env.MOBILE) {
    await page.waitForTimeout(150);
    const lay = await page.evaluate(() => {
      const f = document.querySelector(".ldb-flow").getBoundingClientRect(), ft = document.querySelector(".hc-sec-footer").getBoundingClientRect();
      return { flowBottom: f.bottom + scrollY, footTop: ft.top + scrollY };
    });
    ok("電腦版：頁尾在表單下面（不重疊）", lay.footTop >= lay.flowBottom + 20, JSON.stringify(lay));
  }
  await shot("step4");

  await page.click('.ldb-flow .bk-stepview[data-step="4"] .bk-back');
  ok("第 4 步按上一步 → 第 3 步、勾選還在", (await step()) === "3" && (await cbs.nth(3).isChecked()), await step());
  await page.goBack();
  await page.waitForTimeout(200);
  ok("瀏覽器上一頁 → 回到前一步", (await step()) === "4" || (await step()) === "2", await step());
  await page.click('.ldb-stepnav'); // 不會壞
  await page.goto("http://localhost:8769/longdong/booking/#step-2", { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  ok("重新整理 #step-2：第 1 步選的還在 → 停在第 2 步", (await step()) === "2" && (await page.textContent('.ldb-flow .bk-stepview[data-step="2"] .js-total')) === bar1, await step());

  const ctx2 = await browser.newContext(opts);
  const p2 = await ctx2.newPage();
  await p2.goto("http://localhost:8769/longdong/booking/#step-3", { waitUntil: "networkidle" });
  ok("新開網頁直接打開 #step-3（還沒選東西）→ 從第 1 步開始", (await p2.evaluate(() => document.querySelector(".hc-page-ld_booking").dataset.ldstep)) === "1", "");
  await ctx2.close();
  ok("沒有 JS 錯誤", errs.length === 0, errs.join(" | "));

  await browser.close();
  server.close();
  fs.writeFileSync(path.join(out, `ld-flow-results-${tag}.json`), JSON.stringify(R, null, 1));
  for (const r of R) console.log(r.ok ? "✓" : "✗", r.name, r.ok ? "" : JSON.stringify(r.got));
  const bad = R.filter((r) => !r.ok).length;
  console.log(bad ? `${bad} 項沒過` : `全部 ${R.length} 項通過`);
  process.exit(bad ? 1 : 0);
})();
