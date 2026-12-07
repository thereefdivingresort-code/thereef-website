// 龍洞館 預訂第 1 步（/longdong/booking/）：選出發日期、選項目，右側訂單摘要＋下方合計列即時更新。
// 版面照 Canva 座標（src/_data/ld_booking.json），這支程式把設計稿上的文字（data-id）換成可以操作的控制項：
//   下拉＝看得到的字照 Canva（「Fun Dive 岸潛　▾」），上面疊一個透明的原生 <select>；數量＝「−　2 人　＋」兩邊是按鈕。
// 價格照設計稿（12/06 版，多處「待業主確認」）；沒有價格的項目（AOW、OW＋AOW 聯報）可以選，但顯示「待確認」、不算進合計。
// 「下一步：填資料」：第 2–4 步（填資料、付款）還沒做、也沒接金流（等 Ambre 確認）→ 記住選好的內容（sessionStorage），
//   顯示「第 2 步準備中，請先＋LINE」的提示。
(function () {
  var LINE = "https://line.me/R/ti/p/@011adpiv";
  var KEY = "ldBookingStep1";
  var TBD = "待確認";

  // ===== 價格（照 Canva 第 7 頁；之後業主確認再改這裡） =====
  var EXP = 2500; // ① 體驗潛水／人
  var FUN = { // ② 每人價：1 人／2 人／3 人／4 人以上
    shore: { label: "Fun Dive 岸潛", tiers: [1950, 1450, 1250, 1150], perDive: true },
    boat: { label: "Fun Dive 船潛（一趟 2 支）", tiers: [4900, 3900, 3500, 3300], perDive: false },
  };
  var PADI = [ // ③
    { v: "ow", label: "OW 初級考照（2 天）", price: 15000 },
    { v: "aow", label: "AOW 進階考照", price: null },
    { v: "owaow", label: "OW＋AOW 聯報", price: null },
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
  function relayout(rows) {
    var extra = Math.max(0, rows - 1) * ROW;
    page.style.setProperty("--ldb-extra", extra + "px");
    grow.hidden = !extra;
    grow.style.cssText = "left:" + (CARD5.x - 4) + "px;top:" + (CARD5.y - SEC_TOP.form - 4) + "px;width:" + (CARD5.w + 8) + "px;height:" + (BAR.y + BAR.h - CARD5.y + extra + 8) + "px;" +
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
    if (!mq.matches) relayout(nRows); else relayout(1);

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
    last = { L: L, total: total, tbd: tbd };
    save();
  }

  // ===== 「下一步：填資料」：第 2 步準備中 → 先＋LINE =====
  var MSG = '第 2 步（填資料、付款）準備中，現在請先<a href="' + LINE + '" target="_blank" rel="noopener">＋LINE</a> 預訂，把上面選好的內容傳給我們。';
  function notice(where) {
    var n = document.createElement("p");
    n.className = "ldb-notice ldb-notice-" + where;
    n.setAttribute("role", "status");
    n.hidden = true;
    n.innerHTML = '<span class="ldb-msg">' + MSG + '</span> <button type="button" class="ldb-copy">複製選好的內容</button>';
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
  function summaryText() {
    var out = ["龍洞館預訂（網站第 1 步選好的內容）", "出發日期：" + (S.date ? fmtDate(S.date, "/") : "未選")];
    last.L.forEach(function (x) { if (x.on) out.push(x.text + "：" + (x.amt == null ? TBD : "NT$ " + money(x.amt))); });
    out.push("合計：NT$ " + money(last.total) + (last.tbd ? "（另有待確認項目）" : ""));
    return out.join("\n");
  }
  function showNotice() {
    update(); // 記住選好的內容
    sumNote.hidden = true;
    [nSum, nBar].forEach(function (n) { n.hidden = false; });
    if (sticky && !mq.matches) { // 電腦版：摘要卡跟著變高
      var h = px(nSum, "top") + nSum.offsetHeight + 28;
      sticky.style.height = Math.max(stickyH0, h) + "px";
      stickyCard.style.height = Math.max(cardH0, h) + "px";
    }
  }
  page.addEventListener("click", function (e) {
    var b = e.target.closest('.hc-btn[data-id="' + ID.barBtn + '"], .hc-btn[data-id="' + ID.sumBtn + '"]');
    if (b) {
      e.preventDefault();
      showNotice();
      var n = b.dataset.id === ID.sumBtn ? nSum : nBar;
      if (mq.matches && n.getBoundingClientRect().bottom > innerHeight) n.scrollIntoView({ block: "nearest" });
      return;
    }
    var c = e.target.closest(".ldb-copy");
    if (c) {
      var txt = summaryText();
      var done = function () { c.textContent = "已複製，貼到 LINE 給我們"; setTimeout(function () { c.textContent = "複製選好的內容"; }, 2500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { window.prompt("複製下面的內容：", txt); });
      else window.prompt("複製下面的內容：", txt);
    }
  });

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
  mq.addEventListener ? mq.addEventListener("change", update) : mq.addListener(update);
})();
