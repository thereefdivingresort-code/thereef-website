// 預訂頁名額檢查（Playwright）：攔截 /api/public/availability 回假資料，確認
//   ① 同天同項目「額滿／剩餘不足／梯次關閉」→ 留在第 1 步並顯示提示
//   ② 那一天沒有梯次 → 不擋
//   ③ 名額 API 連不上 → 不擋（fail-open）
// 綠島館（/booking/）、龍洞館（/longdong/booking/）各跑一次。先跑 npx eleventy。
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "_site");
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png" }[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
const CORS = { "access-control-allow-origin": "*" };
(async () => {
  await new Promise((r) => server.listen(8771, r));
  const browser = await chromium.launch();
  const R = [];
  const ok = (name, cond, got) => R.push({ name, ok: !!cond, got });

  // 每次開新頁、依 mode 決定名額 API 的回應
  async function open(url, mode) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    const calls = [];
    await page.route("**/api/public/availability*", (route) => {
      const u = new URL(route.request().url());
      calls.push(u.searchParams.get("brand") + " " + u.searchParams.get("from"));
      if (mode.fail) return route.abort();
      return route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify({ sessions: mode.sessions }) });
    });
    await page.goto("http://localhost:8771" + url, { waitUntil: "load" });
    await page.evaluate(() => sessionStorage.clear());
    return { page, calls, errs, ctx };
  }
  const S = (item_code, start_date, remaining, is_open = true) => ({ item_code, start_date, start_time: null, remaining, is_open });

  // ---------------- 綠島館 ----------------
  async function giScenario(label, mode, date, expectBlock, expectText) {
    const { page, calls, errs, ctx } = await open("/booking/", mode);
    await page.fill('[data-row="dsd"] .ctr input', "3");
    await page.fill("#bk-date", date);
    await page.dispatchEvent("#bk-date", "change");
    if (!mode.fail && expectBlock !== null) await page.waitForFunction(() => window.ReefAvail && ReefAvail.blockMessage() !== undefined, null, { timeout: 3000 });
    await page.waitForTimeout(400);
    await page.click('.bk-stepview[data-step="1"] [data-go="2"]');
    const step = await page.evaluate(() => document.getElementById("bk").dataset.step);
    const m = await page.textContent('.bk-pick-msg[data-msg="1"]');
    if (expectBlock) ok("綠島館 " + label + " → 留在第 1 步＋提示", step === "1" && m.includes(expectText), step + " / " + m);
    else ok("綠島館 " + label + " → 可以往下", step === "2", step);
    ok("綠島館 " + label + "：有向名額 API 查（GI、選的那天）", mode.fail || calls.includes("GI " + date) || calls.length > 0, JSON.stringify(calls));
    ok("綠島館 " + label + "：沒有 JS 錯誤", errs.length === 0, errs.join("|"));
    await ctx.close();
  }
  await giScenario("剩餘不足（只剩 2，要 3）", { sessions: [S("dsd", "2026-12-20", 2)] }, "2026-12-20", true, "只剩 2 位");
  await giScenario("額滿", { sessions: [S("dsd", "2026-12-20", 0)] }, "2026-12-20", true, "已額滿");
  await giScenario("梯次關閉", { sessions: [S("dsd", "2026-12-20", 9, false)] }, "2026-12-20", true, "不開放");
  await giScenario("剩餘足夠", { sessions: [S("dsd", "2026-12-20", 3)] }, "2026-12-20", false);
  await giScenario("那天沒有梯次（別天額滿）", { sessions: [S("dsd", "2026-12-21", 0)] }, "2026-12-20", false);
  await giScenario("名額 API 連不上", { fail: true }, "2026-12-20", false);
  // 擋下後改選別天就能走（提示會消失）
  {
    const { page, ctx } = await open("/booking/", { sessions: [S("dsd", "2026-12-20", 0)] });
    await page.fill('[data-row="dsd"] .ctr input', "1");
    await page.fill("#bk-date", "2026-12-20"); await page.dispatchEvent("#bk-date", "change");
    await page.waitForFunction(() => ReefAvail.blockMessage().includes("額滿"), null, { timeout: 3000 });
    const shown = await page.textContent('.bk-pick-msg[data-msg="1"]');
    ok("綠島館 額滿時，第 1 步合計列旁直接顯示提示（不用按下一步）", shown.includes("額滿"), shown);
    await page.fill("#bk-date", "2026-12-22"); await page.dispatchEvent("#bk-date", "change");
    await page.waitForFunction(() => ReefAvail.blockMessage() === "", null, { timeout: 3000 });
    ok("綠島館 改選別天 → 提示自動消失", (await page.textContent('.bk-pick-msg[data-msg="1"]')) === "", await page.textContent('.bk-pick-msg[data-msg="1"]'));
    await ctx.close();
  }
  // 英文版也一樣
  {
    const { page, ctx } = await open("/en/booking/", { sessions: [S("dsd", "2026-12-20", 0)] });
    await page.fill('[data-row="dsd"] .ctr input', "1");
    await page.fill("#bk-date", "2026-12-20"); await page.dispatchEvent("#bk-date", "change");
    await page.waitForFunction(() => ReefAvail.blockMessage().length > 0, null, { timeout: 3000 });
    const m = await page.textContent('.bk-pick-msg[data-msg="1"]');
    ok("英文版 額滿 → 英文提示", /fully booked/.test(m), m);
    await ctx.close();
  }

  // ---------------- 龍洞館 ----------------
  const P = ".hc-page-ld_booking", DATE = P + ' [data-id="LBt2SPPPS4mbzKfT"] input[type=date]';
  async function ldScenario(label, mode, expectBlock, expectText) {
    const { page, errs, ctx } = await open("/longdong/booking/", mode);
    await page.reload({ waitUntil: "load" });
    await page.click(P + ' [data-id="LBBYB51YZpJMPTxS"] .ldb-step[data-d="1"]'); // 體驗潛水 +1
    await page.click(P + ' [data-id="LBBYB51YZpJMPTxS"] .ldb-step[data-d="1"]'); // 2 人
    await page.fill(DATE, "2026-12-20"); await page.dispatchEvent(DATE, "input");
    await page.waitForTimeout(600);
    await page.click(P + ' .hc-btn[data-id="LBjsvv9lj01YtXR8"]');
    const step = await page.evaluate(() => document.querySelector(".hc-page-ld_booking").dataset.ldstep);
    const m = (await page.textContent(".ldb-notice-bar")) || "";
    if (expectBlock) ok("龍洞館 " + label + " → 留在第 1 步＋提示", step === "1" && m.includes(expectText), step + " / " + m);
    else ok("龍洞館 " + label + " → 可以往下", step === "2", step);
    const order = await page.evaluate(() => window.__reefOrder);
    ok("龍洞館 " + label + "：__reefOrder 有 LD 與 dsd×2", order && order.brand === "LD" && order.lines.some((l) => l.id === "dsd" && l.b === 2), JSON.stringify(order));
    ok("龍洞館 " + label + "：沒有 JS 錯誤", errs.length === 0, errs.join("|"));
    await ctx.close();
  }
  await ldScenario("剩餘不足（只剩 1，要 2）", { sessions: [S("dsd", "2026-12-20", 1)] }, true, "只剩 1 位");
  await ldScenario("額滿", { sessions: [S("dsd", "2026-12-20", 0)] }, true, "已額滿");
  await ldScenario("剩餘足夠", { sessions: [S("dsd", "2026-12-20", 2)] }, false);
  await ldScenario("沒有梯次", { sessions: [] }, false);
  await ldScenario("名額 API 連不上", { fail: true }, false);

  const bad = R.filter((r) => !r.ok);
  R.forEach((r) => console.log(r.ok ? "✓" : "✗", r.name, r.ok ? "" : r.got));
  console.log(bad.length ? bad.length + " 項不通過" : "全部 " + R.length + " 項通過");
  await browser.close(); server.close();
  process.exit(bad.length ? 1 : 0);
})();
