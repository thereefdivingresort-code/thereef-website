// 龍洞館 預訂（/longdong/booking/）：第 1 步選出發日期、選項目，右側訂單摘要＋下方合計列即時更新；第 2–4 步比照綠島館（booking-flow.njk＋booking.js）。
// 版面照 Canva 座標（src/_data/ld_booking.json），這支程式把設計稿上的文字（data-id）換成可以操作的控制項：
//   下拉＝看得到的字照 Canva（「Fun Dive 岸潛　▾」），上面疊一個透明的原生 <select>；數量＝「−　2 人　＋」兩邊是按鈕。
// 價格照設計稿（12/06 版）；12/07 Ambre：AOW 15,000、OW＋AOW 30,000（照課程頁）。price 寫 null 的項目會顯示「待確認」、不算進合計（目前沒有）。
// 第 2–4 步（12/07 Ambre：比照綠島館）：同一個網址一次一步（#step-2 填資料／#step-3 確認條款／#step-4 付款），右側訂單摘要一直在；
//   每一步沒填好不能往下。卡片、欄位、按鈕沿用綠島館 booking.css 的 .bk-* 樣式（ld_booking.css @import）。
//   訂單：館別「龍洞館」、訂單編號開頭「LD」（例 LD20261207-0001）。金流跟綠島館一樣還沒開通（PAYMENT_LIVE = false）：
//   第 4 步請客人先＋LINE 確認名額再付款，匯款帳號、PayPal 同綠島館（12/07 Ambre），備註寫「龍洞館＋姓名＋出發日期」；訂單編號要等伺服器端付款程式（PAYUNi 過審後）才會真的產生，網頁只顯示格式。
(function () {
  var LINE = "https://line.me/R/ti/p/@494ghtbk";
  var KEY = "ldBookingStep1";
  var TBD = "待確認";
  var EMAIL = "thereef.divingresort@gmail.com", PHONE = "0936-871-525";
  var BRANCH = "龍洞館", ORDER_PREFIX = "LD"; // 12/07 Ambre：龍洞館訂單編號開頭 LD＋訂單欄位「館別：龍洞館」
  // 匯款／PayPal（12/07 Ambre：龍洞館用綠島館同一組）＝src/_data/site.json payment 抄過來；改帳號兩邊一起改（ld-booking-flow-test.js 會比對）
  var PAY = {
    domestic: { bank: "中國信託銀行（銀行代碼 822）松山分行", account: "6915 3003 2423", name: "侯又愷" },
    intl: { bank: "CTBC Bank, Sungshan Branch", address: "2F, No.550, Section 5, Zhongxiao E. Rd., Sungshan District, Taipei, Taiwan", account: "00002551 3104 2067 (USD)", swift: "CTBCTWTP255", name: "Hou Yu Kai" },
    paypal: { account: "pioneerken886@gmail.com", noteZh: "付款時被 PayPal 扣除之差額，請到現場以現金補齊。" },
  };
  var PAYMENT_LIVE = false; // 同綠島館 booking.js：PAYUNi 過審後才接伺服器端付款程式（伺服器要再算一次總價、產生 LD 訂單編號）

  // ===== 價格（照 Canva 第 7 頁；之後業主確認再改這裡） =====
  var EXP = 2500; // ① 體驗潛水／人
  var FUN = { // ② 每人價：1 人／2 人／3 人／4 人以上
    shore: { label: "Fun Dive 岸潛", tiers: [1950, 1450, 1250, 1150], perDive: true },
    boat: { label: "Fun Dive 船潛（一趟 2 支）", tiers: [4900, 3900, 3500, 3300], perDive: false },
  };
  var PADI = [ // ③
    { v: "ow", label: "OW 初級考照（2 天）", price: 15000 },
    { v: "aow", label: "AOW 進階考照（2 天）", price: 15000 }, // 課程頁（ld_courses.json）：NT$ 15,000／人，第 1 天＋第 2 天
    { v: "owaow", label: "OW＋AOW 聯報", price: 30000 }, // 課程頁：NT$ 30,000／人（沒寫天數）
  ];
  var ADV = [ // ④
    { v: "review", label: "複習", price: 5000 },
    { v: "ean", label: "高氧 EAN", price: 5000 },
    { v: "efr", label: "緊急反應 EFR", price: 4500 },
    { v: "rescue", label: "救援 Rescue", price: 8000 },
    { v: "dm", label: "潛水長 DM", price: 38000 },
  ];
  var GEAR = [ // ⑤ half＝半日價（null＝只有每日價）
    { v: "light", label: "輕裝", unit: "套", half: null, full: 200 },
    { v: "heavy", label: "重裝", unit: "套", half: 500, full: 900 },
    { v: "set", label: "全套輕重裝", unit: "套", half: 600, full: 1000 },
    { v: "computer", label: "潛水電腦錶", unit: "支", half: 300, full: 500 },
  ];

  // ===== Canva 元素 id =====
  var ID = {
    date: "LBt2SPPPS4mbzKfT",
    exp: { sel: "LBNx4HmMf4C0kx11", unit: "LBVkZ0T8Qm7C9yrZ", n: "LBBYB51YZpJMPTxS", sub: "LB9HPFyKBf72MvSr" },
    fun: { sel: "LB6dvk6RFkylM7P1", qty: "LBKTYRK6qTyVqqTP", n: "LB10GQN4b16NGFQr", sub: "LBntGV4KmfbqlnGk" },
    padi: { sel: "LBMfDVJgtkzHzZnN", unit: "LBvh048klMhWhPC8", n: "LBPd0vJXdJk5Z3HZ", sub: "LBQLCKYMQ2lYdLdH" },
    adv: { sel: "LBZBMSF6yVCfg1c0", unit: "LBLcpCq3gtG75jwM", n: "LBl6rsWJsJPLHC9p", sub: "LBwGXRy7wNxfGGbZ" },
    gear: { pick: "LBfllzxYPSrf330h", sel: "LBLPSgf7cqPNNn4K", qty: "LBYMZ4FsryLFCb2V", n: "LB0r9S1557HGrQdb", sub: "LB760Tj00kWVdY6X" },
    sumDate: "LBtk6CdsWw0Dr9dr", sumVals: "LBWtDVJJmdlJJVPl", sumTotal: "LBCdgmG8pgQdL0C9", sumNote: "LBvw57SgcpzM2NhS",
    barTotal: "LB2xWYLxbPY8ppq5", barBtn: "LBjsvv9lj01YtXR8", sumBtn: "LBVVHZh5JmbGnrw8", gearDesc: "LBxqpq0F5pL2ZVxs",
  };
  // 輸入框在 Canva 上的位置（第 7 頁座標；網頁上預訂頁整頁往下移 138，form 段從 498 開始）
  var SEL_X = 184.571, SEL_W = 299.704, CNT_X = 634.124, CNT_W = 119.879, QTY_X = 494.265, QTY_W = 129.869, BOX_H = 47.952;
  var BOX = {
    date: { x: 154.595, y: 293.176, w: 319.684, sec: "open" },
    exp: 467.006, fun: 678.793, padi: 942.535, adv: 1154.326, gear: 1448.052,
    pick: { x: 184.571, y: 1386.111, w: 659.349 },
  };
  var SEC_TOP = { open: -138, form: 360 }; // Canva y − 這個值 ＝ 該段裡的 y
  var ROW = 58; // ⑤ 裝備每多選一項，往下多一列
  var CARD5 = { x: 154.595, y: 1290.208, w: 719.291, h: 283.723 }, BAR = { y: 1597.906, h: 95.907 };

  var page = document.querySelector(".hc-page-ld_booking");
  if (!page) return;
  var $ = function (id) { return page.querySelector('[data-id="' + id + '"]'); };
  var mq = window.matchMedia("(max-width: 768px)");
  var money = function (n) { return n.toLocaleString("en-US"); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var px = function (el, k) { return parseFloat(el.style[k]) || 0; };

  // ===== 狀態（記在 sessionStorage，回到這頁還在） =====
  var S = { date: "", exp: 0, fun: { type: "shore", n: 0, dives: 1 }, padi: { v: "ow", n: 0 }, adv: { v: "ean", n: 0 }, gear: {} };
  GEAR.forEach(function (g) { S.gear[g.v] = { on: false, full: true, qty: 1, days: 1 }; });
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (saved && saved.v === 1) {
      S.date = saved.date || ""; S.exp = saved.exp | 0;
      Object.assign(S.fun, saved.fun); Object.assign(S.padi, saved.padi); Object.assign(S.adv, saved.adv);
      GEAR.forEach(function (g) { Object.assign(S.gear[g.v], (saved.gear || {})[g.v]); });
    }
  } catch (e) { /* 私密瀏覽等：不記也能用 */ }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(Object.assign({ v: 1 }, S))); } catch (e) { } }

  // ===== 控制項：放在 Canva 文字的位置（電腦版：外框照 Canva 輸入框；手機版：照順序排） =====
  function place(el, box, sec) {
    var w = el.querySelector(".ldb-box");
    w.style.setProperty("--bx", (box.x - px(el, "left")) + "px");
    w.style.setProperty("--by", (box.y - SEC_TOP[sec] - px(el, "top")) + "px");
    w.style.setProperty("--bw", box.w + "px");
    w.style.setProperty("--bh", BOX_H + "px");
  }
  function selectCtl(el, label, options, value, cls) {
    el.classList.add("ldb-ctl");
    el.innerHTML = '<span class="ldb-box ldb-sel ' + (cls || "") + '"><span class="ldb-lbl"></span>' +
      (options ? '<select class="ldb-native" aria-label="' + esc(label) + '">' + options.map(function (o) {
        return '<option value="' + esc(o.v) + '"' + (o.v === value ? " selected" : "") + ">" + esc(o.t) + "</option>";
      }).join("") + "</select>" : "") + "</span>";
    return el.querySelector("select");
  }
  function counterCtl(el, label, unit) {
    el.classList.add("ldb-ctl");
    el.innerHTML = '<span class="ldb-box ldb-ctr"><button type="button" class="ldb-step" data-d="-1" aria-label="' + esc(label) + '減少">−</button>' +
      '<span class="ldb-v" aria-live="polite"></span><button type="button" class="ldb-step" data-d="1" aria-label="' + esc(label) + '增加">＋</button></span>';
    el.dataset.unit = unit;
  }
  function setCounter(el, n, min, max, text) {
    el.querySelector(".ldb-v").textContent = text || n + " " + el.dataset.unit;
    var b = el.querySelectorAll(".ldb-step");
    b[0].disabled = n <= min; b[1].disabled = n >= max;
  }
  function onStep(el, fn) {
    el.addEventListener("click", function (e) {
      var b = e.target.closest(".ldb-step");
      if (b && !b.disabled) { fn(+b.dataset.d); update(); }
    });
  }

  // 出發日期：看得到的是「2026 / 12 / 05（六）　▾」，上面疊透明的日期欄位（點了開日曆）
  var WD = "日一二三四五六";
  function fmtDate(s, sep) {
    var p = s.split("-"); var d = new Date(+p[0], p[1] - 1, +p[2]);
    return p[0] + sep + p[1] + sep + p[2] + "（" + WD[d.getDay()] + "）";
  }
  var dateEl = $(ID.date);
  dateEl.classList.add("ldb-ctl");
  dateEl.innerHTML = '<span class="ldb-box ldb-sel ldb-date"><span class="ldb-lbl"></span><input class="ldb-native" type="date" aria-label="出發日期"></span>';
  var dateIn = dateEl.querySelector("input");
  var t0 = new Date(); t0.setDate(t0.getDate() + 1);
  dateIn.min = t0.getFullYear() + "-" + String(t0.getMonth() + 1).padStart(2, "0") + "-" + String(t0.getDate()).padStart(2, "0");
  dateIn.value = S.date;
  dateIn.addEventListener("input", function () { S.date = dateIn.value; update(); });
  dateIn.addEventListener("click", function () { try { dateIn.showPicker(); } catch (e) { } });
  $("LBFdCZL8VxpkMFLq").addEventListener("click", function () { dateIn.focus(); try { dateIn.showPicker(); } catch (e) { } });

  // ① 體驗潛水：只有一個方案（設計稿沒有 ▾），選人數
  selectCtl($(ID.exp.sel), "體驗潛水", null, null, "ldb-fixed");
  $(ID.exp.sel).querySelector(".ldb-lbl").textContent = "體驗潛水（不用證照）";
  counterCtl($(ID.exp.n), "體驗潛水人數", "人");
  onStep($(ID.exp.n), function (d) { S.exp = clamp(S.exp + d, 0, 20); });

  // ② Fun Dive：岸潛（要選支數）／船潛（一趟 2 支）
  var funSel = selectCtl($(ID.fun.sel), "Fun Dive 方式", [{ v: "shore", t: "岸潛（每人每支）" }, { v: "boat", t: "船潛（一趟 2 支）" }], S.fun.type);
  funSel.addEventListener("change", function () { S.fun.type = funSel.value; update(); });
  counterCtl($(ID.fun.qty), "Fun Dive 支數", "支");
  onStep($(ID.fun.qty), function (d) { S.fun.dives = clamp(S.fun.dives + d, 1, 10); });
  counterCtl($(ID.fun.n), "Fun Dive 人數", "人");
  onStep($(ID.fun.n), function (d) { S.fun.n = clamp(S.fun.n + d, 0, 20); });

  // ③ PADI 考照、④ 進修課程
  [["padi", PADI, "PADI 考照"], ["adv", ADV, "進修課程"]].forEach(function (c) {
    var k = c[0], ids = ID[k];
    var sel = selectCtl($(ids.sel), c[2] + "項目", c[1].map(function (o) { return { v: o.v, t: o.label + "　" + (o.price ? money(o.price) + "／人" : TBD) }; }), S[k].v);
    sel.addEventListener("change", function () { S[k].v = sel.value; update(); });
    counterCtl($(ids.n), c[2] + "人數", "人");
    onStep($(ids.n), function (d) { S[k].n = clamp(S[k].n + d, 0, 20); });
  });

  // ⑤ 裝備租借（可複選）：「已選 N 項」打開勾選清單；每選一項一列（半日／全日、數量、天數）
  var pickEl = $(ID.gear.pick);
  pickEl.classList.add("ldb-ctl");
  pickEl.innerHTML = '<span class="ldb-box ldb-pick"><button type="button" class="ldb-pickbtn" aria-expanded="false" aria-controls="ldb-gear-list"><span class="ldb-lbl"></span></button>' +
    '<span class="ldb-list" id="ldb-gear-list" role="group" aria-label="選擇要租的裝備" hidden>' + GEAR.map(function (g) {
      return '<label><input type="checkbox" value="' + g.v + '"><span>' + g.label + "</span><small>" +
        (g.half ? money(g.half) + " 半日／" + money(g.full) + " 全日" : money(g.full) + "／日") + "</small></label>";
    }).join("") + "</span></span>";
  var pickBtn = pickEl.querySelector(".ldb-pickbtn"), pickList = pickEl.querySelector(".ldb-list");
  function openPick(open) { pickList.hidden = !open; pickBtn.setAttribute("aria-expanded", open ? "true" : "false"); pickEl.classList.toggle("is-open", open); }
  pickBtn.addEventListener("click", function (e) { e.stopPropagation(); openPick(pickList.hidden); });
  document.addEventListener("click", function (e) { if (!pickEl.contains(e.target)) openPick(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !pickList.hidden) { openPick(false); pickBtn.focus(); } });
  pickList.addEventListener("change", function (e) { S.gear[e.target.value].on = e.target.checked; update(); });

  // 裝備每一列＝Canva 那一列的 4 個元素（第 2 列起複製一份，往下 ROW px）
  var gearRow0 = [ID.gear.sel, ID.gear.qty, ID.gear.n, ID.gear.sub].map($);
  var gearRows = [];
  function gearRow(i) {
    if (gearRows[i]) return gearRows[i];
    var els = i === 0 ? gearRow0 : gearRow0.map(function (o) {
      var c = o.cloneNode(false);
      c.removeAttribute("data-id");
      c.style.top = (px(o, "top") + ROW * i) + "px";
      return c;
    });
    if (i > 0) { var after = gearRows[i - 1].els[3]; els.forEach(function (c) { after.after(c); after = c; }); }
    els.forEach(function (e) { e.classList.add("ldb-gr"); });
    var row = { els: els };
    row.sel = selectCtl(els[0], "裝備租借時段", [{ v: "half", t: "半天" }, { v: "full", t: "全天" }], "full", "ldb-gearsel");
    counterCtl(els[1], "裝備數量", "支");
    counterCtl(els[2], "租借天數", "天");
    els[3].classList.add("ldb-ctl");
    row.sel.addEventListener("change", function () { if (row.g) { S.gear[row.g].full = row.sel.value === "full"; update(); } });
    onStep(els[1], function (d) { if (row.g) S.gear[row.g].qty = clamp(S.gear[row.g].qty + d, 1, 10); });
    onStep(els[2], function (d) { if (row.g) S.gear[row.g].days = clamp(S.gear[row.g].days + d, 1, 14); });
    gearRows[i] = row;
    var top = BOX.gear + ROW * i;
    place(els[0], { x: SEL_X, y: top, w: SEL_W }, "form");
    place(els[1], { x: QTY_X, y: top, w: QTY_W }, "form");
    place(els[2], { x: CNT_X, y: top, w: CNT_W }, "form");
    return row;
  }

  // 電腦版：裝備多選幾項 → 第 ⑤ 張卡變高，下面的說明、合計列、頁尾一起往下移
  var hc = page, secForm = page.querySelector(".hc-sec-form"), secFoot = page.querySelector(".hc-sec-footer");
  var bgFoot = page.querySelector('.hc-bg img[src*="ld_booking_s_footer"]');
  var wrap = page.querySelector(".hc-stickywrap");
  var base = { hc: px(hc, "height"), form: px(secForm, "height"), foot: px(secFoot, "top"), bg: bgFoot ? px(bgFoot, "top") : 0, wrap: wrap ? px(wrap, "height") : 0 };
  var grow = document.createElement("div");
  grow.className = "ldb-grow";
  grow.setAttribute("aria-hidden", "true");
  grow.innerHTML = '<div class="ldb-grow-card"></div><div class="ldb-grow-bar"></div>';
  secForm.prepend(grow);
  [ID.gearDesc, ID.barTotal].forEach(function (id) { $(id).classList.add("ldb-shift"); });
  page.querySelector('.hc-btn[data-id="' + ID.barBtn + '"]').classList.add("ldb-shift");
  function relayout(rows) { setExtra(Math.max(0, rows - 1) * ROW, true); }
  // extra＝選購段（form）比原本高多少 px：裝備多選（第 1 步）或第 2–4 步的表單高度
  function setExtra(extra, gear) {
    page.style.setProperty("--ldb-extra", (gear ? extra : 0) + "px");
    grow.hidden = !(gear && extra);
    if (gear) grow.style.cssText = "left:" + (CARD5.x - 4) + "px;top:" + (CARD5.y - SEC_TOP.form - 4) + "px;width:" + (CARD5.w + 8) + "px;height:" + (BAR.y + BAR.h - CARD5.y + extra + 8) + "px;" +
      "--c5h:" + (CARD5.h + extra) + "px;--bary:" + (BAR.y - CARD5.y + extra + 4) + "px";
    hc.style.height = base.hc + extra + "px";
    secForm.style.height = base.form + extra + "px";
    secFoot.style.top = base.foot + extra + "px";
    if (bgFoot) bgFoot.style.top = base.bg + extra + "px";
    if (wrap) wrap.style.height = base.wrap + extra + "px";
  }

  // ===== 計算＋畫面更新 =====
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function find(list, v) { return list.filter(function (o) { return o.v === v; })[0] || list[0]; }
  function calc() {
    var L = [];
    // 每一類：{ key, label（摘要左欄）, text（複製給 LINE 的一行）, amt（null＝待確認）, on }
    L.push({ k: "exp", on: S.exp > 0, amt: EXP * S.exp, text: "體驗潛水 " + S.exp + " 人" });
    var f = FUN[S.fun.type], tier = f.tiers[Math.min(S.fun.n, 4) - 1] || f.tiers[0];
    L.push({ k: "fun", on: S.fun.n > 0, amt: tier * S.fun.n * (f.perDive ? S.fun.dives : 1),
      text: f.label + " " + S.fun.n + " 人" + (f.perDive ? " × " + S.fun.dives + " 支" : "") + "（每人 " + money(tier) + "）" });
    var p = find(PADI, S.padi.v);
    L.push({ k: "padi", on: S.padi.n > 0, amt: p.price == null ? null : p.price * S.padi.n, text: "PADI " + p.label + " " + S.padi.n + " 人" });
    var a = find(ADV, S.adv.v);
    L.push({ k: "adv", on: S.adv.n > 0, amt: a.price * S.adv.n, text: "進修 " + a.label + " " + S.adv.n + " 人" });
    var gs = GEAR.filter(function (g) { return S.gear[g.v].on; }), gAmt = 0, gTxt = [];
    gs.forEach(function (g) {
      var s = S.gear[g.v], full = s.full || !g.half, unit = full ? g.full : g.half;
      gAmt += unit * s.qty * s.days;
      gTxt.push(g.label + (g.half ? (full ? "（全天）" : "（半天）") : "") + " " + s.qty + " " + g.unit + " × " + s.days + " 天");
    });
    L.push({ k: "gear", on: gs.length > 0, amt: gAmt, text: "裝備租借：" + gTxt.join("、") });
    return L;
  }
  var last = null;
  function update() {
    var L = calc(), by = {};
    L.forEach(function (x) { by[x.k] = x; });
    var subText = function (x) { return !x.on ? "0" : x.amt == null ? TBD : money(x.amt); };

    // 出發日期
    dateEl.querySelector(".ldb-lbl").textContent = (S.date ? fmtDate(S.date, " / ") : "請選擇出發日期") + "　▾";
    $(ID.sumDate).textContent = S.date ? fmtDate(S.date, " / ") + "出發" : "尚未選擇出發日期";
    // ①
    $(ID.exp.unit).textContent = money(EXP) + "／人";
    setCounter($(ID.exp.n), S.exp, 0, 20);
    $(ID.exp.sub).textContent = subText(by.exp);
    // ②
    var f = FUN[S.fun.type];
    $(ID.fun.sel).querySelector(".ldb-lbl").textContent = f.label.replace("（一趟 2 支）", "") + "　▾";
    var q = $(ID.fun.qty);
    q.classList.toggle("is-fixed", !f.perDive);
    setCounter(q, S.fun.dives, 1, 10, f.perDive ? null : "一趟 2 支");
    setCounter($(ID.fun.n), S.fun.n, 0, 20);
    $(ID.fun.sub).textContent = subText(by.fun);
    // ③ ④
    [["padi", PADI], ["adv", ADV]].forEach(function (c) {
      var k = c[0], o = find(c[1], S[k].v);
      $(ID[k].sel).querySelector(".ldb-lbl").textContent = o.label + "　▾";
      $(ID[k].unit).textContent = o.price ? money(o.price) + "／人" : TBD;
      setCounter($(ID[k].n), S[k].n, 0, 20);
      $(ID[k].sub).textContent = subText(by[k]);
    });
    // ⑤
    var gs = GEAR.filter(function (g) { return S.gear[g.v].on; });
    pickEl.querySelector(".ldb-lbl").textContent = "已選 " + gs.length + " 項" + (gs.length ? "：" + gs.map(function (g) { return g.label; }).join("、") : "") + "　　　▾";
    pickList.querySelectorAll("input").forEach(function (c) { c.checked = S.gear[c.value].on; });
    var nRows = Math.max(1, gs.length);
    for (var i = 0; i < Math.max(nRows, gearRows.length); i++) {
      var row = gearRow(i), g = gs[i];
      row.els.forEach(function (e) { e.hidden = i >= nRows; });
      row.g = g ? g.v : null;
      row.els[0].classList.toggle("is-empty", !g);
      row.els[1].classList.toggle("is-off", !g); row.els[2].classList.toggle("is-off", !g);
      if (!g) {
        row.els[0].querySelector(".ldb-lbl").textContent = "請先從上方選擇裝備";
        row.sel.disabled = true;
        setCounter(row.els[1], 1, 1, 1); setCounter(row.els[2], 1, 1, 1);
        row.els[3].textContent = "0";
        continue;
      }
      var s = S.gear[g.v], full = s.full || !g.half;
      row.sel.disabled = !g.half;
      row.sel.value = full ? "full" : "half";
      row.els[0].classList.toggle("ldb-fixed", !g.half);
      row.els[0].querySelector(".ldb-lbl").textContent = g.label + "（" + (g.half ? (full ? "全天" : "半天") + "　▾" : "每日") + "）";
      row.els[1].dataset.unit = g.unit;
      setCounter(row.els[1], s.qty, 1, 10);
      setCounter(row.els[2], s.days, 1, 14);
      row.els[3].textContent = money((full ? g.full : g.half) * s.qty * s.days);
    }
    if (step > 1) layoutFlow(); else if (!mq.matches) relayout(nRows); else relayout(1);

    // 摘要＋合計
    var total = 0, tbd = false;
    $(ID.sumVals).textContent = L.map(function (x) {
      if (!x.on) return "—";
      if (x.amt == null) { tbd = true; return TBD; }
      total += x.amt; return "NT$ " + money(x.amt);
    }).join("\n");
    var extraTxt = tbd ? '<span class="ldb-tbd">＋待確認</span>' : "";
    $(ID.sumTotal).innerHTML = "NT$ " + money(total) + extraTxt;
    $(ID.barTotal).innerHTML = "合計　NT$ " + money(total) + extraTxt;
    page.querySelectorAll(".js-total").forEach(function (el) { el.innerHTML = "NT$ " + money(total) + extraTxt; });
    last = { L: L, total: total, tbd: tbd };
    var rl = reefLines();
    window.__reefOrder = { brand: "LD", total: total, lines: rl }; // 跟綠島館同格式：{ id, a, b }，id 對應 prices.json（下單、查名額都用這份）
    if (window.ReefAvail) ReefAvail.sync("LD", S.date, rl, showAvail); // S3：選了日期就查名額（查不到不擋）
    save();
  }
  // 目前選的項目 → prices.json 的代號與數量（a、b 的意義同 pricing.js）
  var PADI_ID = { ow: "ow", aow: "aow", owaow: "ow-aow" }, ADV_ID = { review: "reactive", ean: "ean", efr: "efr", rescue: "rescue", dm: "dm" };
  function reefLines() {
    var out = [];
    if (S.exp > 0) out.push({ id: "dsd", a: 0, b: S.exp });
    if (S.fun.n > 0) out.push({ id: S.fun.type === "boat" ? "fun-boat" : "fun-shore", a: S.fun.n, b: FUN[S.fun.type].perDive ? S.fun.dives : 1 });
    if (S.padi.n > 0) out.push({ id: PADI_ID[S.padi.v], a: 0, b: S.padi.n });
    if (S.adv.n > 0) out.push({ id: ADV_ID[S.adv.v], a: 0, b: S.adv.n });
    GEAR.forEach(function (g) {
      var s = S.gear[g.v];
      if (!s.on) return;
      var full = s.full || !g.half, base = g.v === "light" ? "gear-light" : "gear-" + (g.v === "set" ? "full" : g.v) + (full ? "-full" : "-half");
      out.push({ id: base, a: 0, b: s.qty * s.days });
    });
    return out;
  }
  // 名額提示：只在第 1 步顯示，且只清掉自己放的字
  var availOn = false;
  function showAvail(m) {
    if (step !== 1) return;
    if (m) { availOn = true; msg(1, m); } else if (availOn) { availOn = false; msg(1, ""); }
  }

  // ===== 第 2–4 步（比照綠島館 booking-flow.njk／booking.js） =====
  // 電腦版：第 2–4 步時，選購段（form）的卡片、底圖收起來，換成一般排版的表單（x 154、寬 720，跟選購卡片同一欄），
  //   下面的頁尾跟著上下移（setExtra）；開頭的「出發日期」「開始訂製」換成步驟標籤（同綠島館）。手機版：照順序排。
  var STEP_NAMES = { 1: "選購", 2: "填資料", 3: "確認條款", 4: "付款" };
  var SUM_NEXT = { 1: ["下一步：填資料", 2], 2: ["下一步：確認條款", 3], 3: ["前往付款", 4] };
  var LINE_A = '<a class="bk-hl" href="' + LINE + '" target="_blank" rel="noopener">';
  var today = new Date();
  var ORDER_EX = ORDER_PREFIX + today.getFullYear() + String(today.getMonth() + 1).padStart(2, "0") + String(today.getDate()).padStart(2, "0") + "-0001";
  var totalbar = function (back, next, n) {
    return '<div class="bk-card bk-totalbar"><p class="bk-total-text">合計　<strong class="js-total">NT$ 0</strong></p>' +
      '<button type="button" class="bk-btn bk-back" data-go="' + back + '">上一步</button>' +
      (next ? '<button type="button" class="bk-btn bk-next" data-go="' + next[1] + '">' + next[0] + "</button>" : "") +
      (n ? '<p class="bk-pick-msg" data-msg="' + n + '" role="status" aria-live="polite"></p>' : "") + "</div>";
  };
  var flow = document.createElement("form");
  flow.className = "ldb-flow";
  flow.id = "ld-booking-form";
  flow.noValidate = true;
  flow.hidden = true;
  flow.innerHTML =
    '<input type="hidden" name="branch" value="' + BRANCH + '"><input type="hidden" name="orderPrefix" value="' + ORDER_PREFIX + '">' +
    // ---------- 第 2 步：填資料（欄位同綠島館） ----------
    '<div class="bk-stepview" data-step="2" hidden>' +
      '<section class="bk-card bk-stepcard" aria-labelledby="ldb-s2-h"><h2 class="bk-title" id="ldb-s2-h"><span class="bk-num">2</span>聯絡人資料</h2>' +
        '<p class="bk-intro">出發前我們會用電話或 LINE 跟你確認集合時間和地點；出生年月日是保險要用的。</p>' +
        '<div class="bk-fields">' +
          '<label class="bk-field"><span>聯絡人姓名</span><input name="name" required placeholder="你的名字" autocomplete="name"></label>' +
          '<label class="bk-field"><span>手機</span><input name="phone" required placeholder="09xx-xxx-xxx" inputmode="tel" autocomplete="tel"></label>' +
          '<label class="bk-field"><span>Email</span><input name="email" type="email" required placeholder="name@example.com" autocomplete="email"></label>' +
          '<label class="bk-field"><span>出生年月日（保險用）</span><input name="birthday" type="date" required></label>' +
          '<label class="bk-field"><span>緊急聯絡人</span><input name="emergencyName" required placeholder="姓名／關係"></label>' +
          '<label class="bk-field"><span>緊急聯絡人電話</span><input name="emergencyPhone" required placeholder="09xx-xxx-xxx" inputmode="tel"></label>' +
        '</div>' +
        '<label class="bk-field bk-field-wide"><span>備註（健康狀況、近視度數、潛水經驗）</span><textarea name="note" rows="3" placeholder="例如：近視 400 度、上次潛水是 2024 年。"></textarea></label>' +
      '</section>' +
      '<section class="bk-card bk-stepcard" aria-labelledby="ldb-s2b-h"><h2 class="bk-title" id="ldb-s2b-h"><span class="bk-num">2</span>其他參加者</h2>' +
        '<p class="bk-intro">每位參加者都要填姓名和出生年月日（保險用）。只有你一個人就不用填。</p>' +
        '<div id="ldb-participants"></div><button type="button" class="bk-link" id="ldb-add-person">＋ 新增參加者</button>' +
      '</section>' + totalbar(1, SUM_NEXT[2], 2) +
    '</div>' +
    // ---------- 第 3 步：確認訂單內容＋條款 ----------
    '<div class="bk-stepview" data-step="3" hidden>' +
      '<section class="bk-card bk-stepcard" aria-labelledby="ldb-s3a-h"><h2 class="bk-title" id="ldb-s3a-h"><span class="bk-num">3</span>確認訂單內容</h2>' +
        '<dl class="ldb-review" id="ldb-review"></dl>' +
      '</section>' +
      '<section class="bk-card bk-stepcard" aria-labelledby="ldb-s3-h"><h2 class="bk-title" id="ldb-s3-h"><span class="bk-num">3</span>確認條款</h2>' +
        '<p class="bk-intro">請先看過條款，四個都勾選才能前往付款。條款會開在新分頁，填的資料不會不見。</p>' +
        '<div class="bk-checks">' +
          '<label><input type="checkbox" class="bk-check" required> 我已閱讀並同意〈<a href="/longdong/terms/" target="_blank" rel="noopener">服務條款</a>〉</label>' +
          '<label><input type="checkbox" class="bk-check" required> 我已閱讀並同意〈<a href="/longdong/privacy/" target="_blank" rel="noopener">隱私權政策</a>〉</label>' +
          '<label><input type="checkbox" class="bk-check" required> 我已閱讀並同意〈<a href="/longdong/refund/" target="_blank" rel="noopener">退款與停航政策</a>〉</label>' +
          '<label><input type="checkbox" class="bk-check" required> 潛水行程：我會在出發前填寫 PADI 健康問卷</label>' +
        '</div>' +
      '</section>' + totalbar(2, SUM_NEXT[3], 3) +
    '</div>' +
    // ---------- 第 4 步：付款（同綠島館：線上刷卡開通中 → 先＋LINE 確認名額，再用匯款／PayPal 付款） ----------
    '<div class="bk-stepview" data-step="4" hidden>' +
      '<section class="bk-card bk-stepcard" aria-labelledby="ldb-s4-h"><h2 class="bk-title" id="ldb-s4-h"><span class="bk-num">4</span>付款</h2>' +
        '<p class="bk-intro">線上刷卡開通中，目前請用<strong>銀行匯款</strong>或 <strong>PayPal</strong> 付款。</p>' +
        '<p class="bk-paymsg" role="status">請先加 ' + LINE_A + 'LINE 官方帳號</a>，把下面的訂單內容傳給我們，<strong class="bk-hl">確認名額後再付款</strong>。' +
          '也可以來電 <a href="tel:' + PHONE.replace(/-/g, "") + '">' + PHONE + '</a> 或寫信到 <a href="mailto:' + EMAIL + '">' + EMAIL + "</a>。</p>" +
        '<p class="ldb-copyline"><button type="button" class="ldb-copy" data-copy="order">複製訂單內容</button>' +
          '<span class="bk-muted">複製後貼到 LINE 給我們（館別、出發日期、聯絡人、參加者、項目和合計都在裡面）。</span></p>' +
        '<p class="ldb-paynote"><strong>龍洞館訂單：</strong>匯款／PayPal 備註請寫「龍洞館＋姓名＋出發日期」，付款後傳 LINE 告訴我們（附匯款帳號後五碼或 PayPal 付款紀錄）。</p>' +
        '<div class="bk-info bk-pay">' +
          '<div><h3>國內匯款</h3><p>' + PAY.domestic.bank + '<br>帳號　<b>' + PAY.domestic.account + '</b><br>戶名　' + PAY.domestic.name + '</p></div>' +
          '<div><h3>國外匯款</h3><p lang="en">' + PAY.intl.bank + '<br>Bank address: ' + PAY.intl.address + '<br>A/C no. <b>' + PAY.intl.account + '</b><br>SWIFT code: <b>' + PAY.intl.swift + '</b><br>A/C name: ' + PAY.intl.name + '</p></div>' +
          '<div><h3>PayPal</h3><p>帳號　<b>' + PAY.paypal.account + '</b><br>' + PAY.paypal.noteZh + '</p></div>' +
        '</div>' +
      '</section>' +
      '<section class="bk-card bk-stepcard" aria-labelledby="ldb-s4b-h"><h2 class="bk-title" id="ldb-s4b-h"><span class="bk-num">4</span>付款完成之後</h2>' +
        '<div class="bk-success"><span class="bk-success-check" aria-hidden="true">✓</span><div>' +
          '<p class="bk-success-h">預訂成功！</p>' +
          '<p class="bk-muted">館別　' + BRANCH + '<br>訂單編號　<span class="js-order-no">' + ORDER_PREFIX + ' 開頭（例：<span class="ldb-orderex">' + ORDER_EX + '</span>），付款完成後會顯示在這裡和確認信上</span></p>' +
          '<p>確認信會寄到你填的 Email，裡面有訂單明細和付款紀錄。<br>出發前，我們會用電話或 LINE 跟你確認集合時間和地點。<br>沒收到確認信？先看垃圾信件匣，或<a href="' + LINE + '" target="_blank" rel="noopener">加 LINE</a> 找我們。</p>' +
        '</div></div>' +
        '<div class="bk-info">' +
          '<div><h3>付款方式</h3><p>銀行匯款、PayPal；線上刷卡（PAYUNi 統一金流）開通中。</p></div>' +
          '<div><h3>改期或取消</h3><p>天候或海況造成的取消，可以改期或退款。其他情況請看<a href="/longdong/refund/">〈退款與停航政策〉</a>。</p></div>' +
          '<div><h3>查詢訂單</h3><p>用確認信上的訂單編號，傳 LINE 給我們（<a href="/longdong/about/#contact">聯絡我們</a>）。</p></div>' +
        '</div>' +
      '</section>' + totalbar(3, null, 0) +
    '</div>';
  flow.addEventListener("submit", function (e) { e.preventDefault(); });
  secForm.appendChild(flow);
  var views = flow.querySelectorAll(".bk-stepview");

  // 開頭：步驟標籤（第 2–4 步時取代出發日期、開始訂製）
  var secOpen = page.querySelector(".hc-sec-open");
  var cover = document.createElement("div");
  cover.className = "ldb-cover";
  cover.setAttribute("aria-hidden", "true");
  var nav = document.createElement("ol");
  nav.className = "bk-steps ldb-stepnav";
  nav.setAttribute("aria-label", "預訂步驟");
  nav.innerHTML = [1, 2, 3, 4].map(function (n) { return '<li data-s="' + n + '"><span class="bk-num">' + n + "</span>" + STEP_NAMES[n] + "</li>"; }).join("");
  secOpen.appendChild(cover);
  secOpen.appendChild(nav);
  var eyebrow = $("LBzXpDnyHzjnLP2q");
  var sumBtn = page.querySelector('.hc-btn[data-id="' + ID.sumBtn + '"]');

  // 第 1 步「下一步」沒選好時的提示（右側摘要卡＋合計列下面各一個）
  function notice(where) {
    var n = document.createElement("p");
    n.className = "ldb-notice ldb-notice-" + where;
    n.setAttribute("role", "status");
    n.hidden = true;
    return n;
  }
  var sumNote = $(ID.sumNote), sticky = page.querySelector(".hc-sticky"), stickyCard = page.querySelector(".hc-sticky-card");
  var nSum = notice("sum"), nBar = notice("bar");
  sumNote.after(nSum);
  var barTotal = $(ID.barTotal), barBtn = page.querySelector('.hc-btn[data-id="' + ID.barBtn + '"]');
  barBtn.after(nBar);
  nSum.style.cssText = "left:" + px(sumNote, "left") + "px;top:" + px(sumNote, "top") + "px;width:" + px(sumNote, "width") + "px";
  nBar.style.cssText = "left:" + px(barTotal, "left") + "px;top:" + (BAR.y + BAR.h - SEC_TOP.form + 10) + "px;width:" + (CARD5.w - 60) + "px";
  var stickyH0 = sticky ? px(sticky, "height") : 0, cardH0 = stickyCard ? px(stickyCard, "height") : 0;
  function msg(n, t) {
    if (n === 1) {
      [nSum, nBar].forEach(function (el) { el.textContent = t || ""; el.hidden = !t; });
      sumNote.hidden = !!t;
      if (sticky && !mq.matches) { // 電腦版：摘要卡跟著變高
        var h = t ? px(nSum, "top") + nSum.offsetHeight + 28 : 0;
        sticky.style.height = Math.max(stickyH0, h) + "px";
        stickyCard.style.height = Math.max(cardH0, h) + "px";
      }
      return;
    }
    var el = flow.querySelector('.bk-pick-msg[data-msg="' + n + '"]');
    if (el) el.textContent = t || "";
  }

  function check(s, quiet) { // 這一步可以往下走嗎？不行就回傳提示文字（同綠島館）
    if (s === 1) {
      update();
      if (!last.L.some(function (x) { return x.on; })) return "請至少選一個項目，人數要大於 0。";
      if (!S.date) return "請先選出發日期（最上面）。";
      var full = window.ReefAvail && ReefAvail.blockMessage(); // S3：這天已額滿或不開放
      if (full) return full;
    }
    if (s === 2) {
      var bad = [].slice.call(views[0].querySelectorAll("input, textarea")).filter(function (el) { return !el.checkValidity(); })[0];
      if (bad) { if (!quiet) bad.reportValidity(); return "還有欄位沒填好。"; }
    }
    if (s === 3) {
      if ([].slice.call(views[1].querySelectorAll("input[type=checkbox]")).some(function (el) { return !el.checked; })) return "四個都要勾選才能前往付款。";
    }
    return "";
  }
  var step = 1;
  function layoutFlow() {
    if (mq.matches) { setExtra(0, false); return; }
    // 表單從選購段 y 11 開始（跟第一張選購卡、右側摘要卡同高），下面留 66（同第 1 步合計列到頁尾的距離）；至少放得下摘要卡
    var h = Math.max(11 + flow.offsetHeight + 42, 11 + cardH0 + 66);
    setExtra(h - base.form, false);
  }
  function show(s) {
    step = s;
    page.dataset.ldstep = s;
    page.classList.toggle("ldb-steps-on", s > 1);
    flow.hidden = s === 1;
    for (var i = 0; i < views.length; i++) views[i].hidden = i + 2 !== s;
    eyebrow.textContent = "BOOKING　·　線上預訂（第 " + s + " 步：" + STEP_NAMES[s] + "）";
    nav.querySelectorAll("li").forEach(function (li) { li.classList.toggle("is-on", +li.dataset.s === s); });
    sumBtn.hidden = !SUM_NEXT[s];
    if (SUM_NEXT[s]) { sumBtn.textContent = SUM_NEXT[s][0]; sumBtn.dataset.go = SUM_NEXT[s][1]; }
    [1, 2, 3].forEach(function (n) { msg(n); });
    if (s === 3) review();
    update();
  }
  function go(to) {
    if (to > step) {
      for (var s = step; s < to; s++) { var t = check(s); if (t) { msg(s, t); if (s === 1 && mq.matches) nBar.scrollIntoView({ block: "nearest" }); return; } }
    }
    // S4：PAYMENT_LIVE 開了才會在「前往付款」時先把訂單送到伺服器（伺服器重算總價、佔名額）；送審版（false）完全不送
    if (PAYMENT_LIVE && to === 4 && step < 4 && !submitOrder(function () { go(to); })) return;
    if (location.hash !== "#step-" + to) history.pushState(null, "", to === 1 ? location.pathname + location.search : "#step-" + to);
    show(to);
    window.scrollTo({ top: 0 });
  }
  // 第 1 步的兩個「下一步：填資料」（沒有 JS 時是 LINE 連結）
  barBtn.dataset.go = "2";
  sumBtn.dataset.go = "2";
  page.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]");
    if (b) { e.preventDefault(); go(+b.dataset.go); return; }
    var c = e.target.closest(".ldb-copy");
    if (c) {
      var txt = orderText();
      var done = function () { c.textContent = "已複製，貼到 LINE 給我們"; setTimeout(function () { c.textContent = "複製訂單內容"; }, 2500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { window.prompt("複製下面的內容：", txt); });
      else window.prompt("複製下面的內容：", txt);
    }
  });
  // 瀏覽器的上一頁／下一頁、重新整理：只能回到已經填好的步驟（同綠島館）
  function fromHash() {
    var want = +((location.hash.match(/^#step-([2-4])$/) || [0, 1])[1]);
    var ok = 1;
    while (ok < want && !check(ok, true)) ok++;
    if (ok !== want) history.replaceState(null, "", ok === 1 ? location.pathname + location.search : "#step-" + ok);
    show(ok);
  }
  window.addEventListener("popstate", fromHash);

  // 新增參加者：每位都要姓名和出生年月日（同綠島館）
  var people = 1;
  flow.querySelector("#ldb-add-person").addEventListener("click", function () {
    people++;
    var box = document.createElement("div");
    box.className = "bk-fields";
    box.innerHTML = '<label class="bk-field"><span>參加者 ' + people + ' 姓名</span><input name="p' + people + '_name" required></label>' +
      '<label class="bk-field"><span>出生年月日</span><input name="p' + people + '_birthday" type="date" required></label>';
    flow.querySelector("#ldb-participants").appendChild(box);
    layoutFlow();
  });

  // 訂單內容（第 3 步確認、第 4 步複製給 LINE）
  function order() {
    var f = function (n) { var el = flow.elements[n]; return el ? el.value.trim() : ""; };
    var others = [];
    for (var i = 2; i <= people; i++) if (f("p" + i + "_name")) others.push({ name: f("p" + i + "_name"), birthday: f("p" + i + "_birthday") });
    return {
      branch: f("branch"), prefix: f("orderPrefix"), date: S.date ? fmtDate(S.date, " / ") : "",
      name: f("name"), phone: f("phone"), email: f("email"), birthday: f("birthday"),
      emergency: f("emergencyName") + "　" + f("emergencyPhone"), note: f("note"), others: others,
      items: last.L.filter(function (x) { return x.on; }), total: last.total, tbd: last.tbd,
    };
  }
  function amtText(x) { return x.amt == null ? TBD : "NT$ " + money(x.amt); }
  function review() {
    var o = order();
    var row = function (k, v) { return "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"; };
    flow.querySelector("#ldb-review").innerHTML =
      row("館別", esc(o.branch)) +
      row("訂單編號", esc(o.prefix) + " 開頭（例：" + ORDER_EX + "），確認名額、付款完成後給你") +
      row("出發日期", esc(o.date)) +
      row("聯絡人", esc(o.name) + "　" + esc(o.phone) + "<br>" + esc(o.email)) +
      row("參加人數", (1 + o.others.length) + " 位" + (o.others.length ? "（" + [o.name].concat(o.others.map(function (p) { return p.name; })).map(esc).join("、") + "）" : "")) +
      row("項目", '<ul class="ldb-review-items">' + o.items.map(function (x) { return "<li><span>" + esc(x.text) + "</span><b>" + amtText(x) + "</b></li>"; }).join("") + "</ul>") +
      row("合計", "<strong>NT$ " + money(o.total) + "</strong>" + (o.tbd ? '<span class="ldb-review-tbd">「待確認」的項目還沒有價格，不算在合計裡，確認名額時另外報價。</span>' : ""));
  }
  function orderText() {
    var o = order();
    var out = ["綠芙潛水 龍洞館 線上預訂", "館別：" + o.branch, "訂單編號：確認名額後提供（" + o.prefix + " 開頭）", "出發日期：" + (o.date || "未選"),
      "聯絡人：" + o.name + "／" + o.phone + "／" + o.email, "出生年月日：" + o.birthday, "緊急聯絡人：" + o.emergency];
    o.others.forEach(function (p, i) { out.push("參加者 " + (i + 2) + "：" + p.name + "（" + p.birthday + "）"); });
    if (o.note) out.push("備註：" + o.note);
    out.push("— 項目 —");
    o.items.forEach(function (x) { out.push(x.text + "：" + amtText(x)); });
    out.push("合計：NT$ " + money(o.total) + (o.tbd ? "（另有待確認項目，請另外報價）" : ""));
    return out.join("\n");
  }
  // 第 4 步「前往付款」：PAYMENT_LIVE = false（同綠島館送審版）只顯示開通中訊息；PAYUNi 過審後在這裡接伺服器端付款程式
  //   （送出 branch＝龍洞館、orderPrefix＝LD；伺服器再算一次總價、產生 LD 訂單編號）
  var sentKey = "", sending = false;
  // 送單：已經成功送過同一份內容就直接放行；否則送出、成功後再呼叫 again()。回傳 true＝可以直接往下
  function submitOrder(again) {
    var payload = ReefOrder.collect(flow, { brand: "LD", date: S.date, lang: "zh", lines: reefLines() });
    var key = JSON.stringify(payload);
    if (sentKey === key) return true;
    if (sending) return false;
    sending = true; msg(3, "送出訂單中……");
    ReefOrder.submit(payload).then(function (res) {
      sending = false; sentKey = key; window.__reefOrderResult = res; msg(3, "");
      flow.querySelectorAll(".js-order-no").forEach(function (el) { el.textContent = res.order_no; });
      // W06 ①：第 4 步換成「線上刷卡」畫面（pay-client.js）
      if (window.ReefPay) ReefPay.enhance(flow.querySelector('.bk-stepview[data-step="4"]'), Object.assign({ brand: "LD" }, res), { en: false });
      again();
    }, function (err) { sending = false; msg(3, err.message); });
    return false;
  }
  if (PAYMENT_LIVE) ReefOrder.mountHoneypot(flow);
  // W06 ①：從 PAYUNi 付完被導回（?pay=ok|fail&order=…）→ 在第 1 步最上面顯示結果
  if (PAYMENT_LIVE && window.ReefPay) {
    var v1 = flow.querySelector('.bk-stepview[data-step="1"]');
    if (v1) ReefPay.showReturn(v1.firstElementChild, { en: false, brand: "LD" });
  }
  if (window.ResizeObserver) new ResizeObserver(function () { if (step > 1) layoutFlow(); }).observe(flow);
  function startSteps() { fromHash(); }

  // 第一次排版
  place(dateEl, BOX.date, "open");
  [["exp", SEL_X, SEL_W], ["fun", SEL_X, SEL_W], ["padi", SEL_X, SEL_W], ["adv", SEL_X, SEL_W]].forEach(function (c) {
    var k = c[0];
    place($(ID[k].sel), { x: SEL_X, y: BOX[k], w: SEL_W }, "form");
    place($(ID[k].n), { x: CNT_X, y: BOX[k], w: CNT_W }, "form");
  });
  place($(ID.fun.qty), { x: QTY_X, y: BOX.fun, w: QTY_W }, "form");
  place(pickEl, BOX.pick, "form");
  page.classList.add("ldb-ready");
  update();
  startSteps();
  mq.addEventListener ? mq.addEventListener("change", update) : mq.addListener(update);
})();
