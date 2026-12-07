// 照 Canva 排版頁面的彈出視窗（資料檔 popups → canvas-page.njk 的 .hc-pop，例如龍洞館首頁的公車時刻表）
// - 點連到 #<視窗 id> 的連結打開（例如龍洞館首頁、關於頁的「查看公車時刻表 →」）；網址帶 #<視窗 id>（例如 /longdong/#bus）進來也會打開
// - 按 ✕、Esc、點視窗外面關閉；打開時焦點移到視窗裡、Tab 只在視窗裡轉，關閉後回到原本的連結
// - 從連結打開的：關閉後畫面回到打開前的捲動位置（電腦版打開時可能捲到視窗；手機鎖住背景捲動、iOS 可能跳到頁首），
//   焦點回到連結時不捲動；網址帶 #<id> 進來的：關閉後停在視窗那段
// - 電腦版：視窗在 Canva 的位置；手機版（longdong.css）：畫面正中間的卡片，後面一層半透明遮罩
(function () {
  var pops = document.querySelectorAll(".hc-pop");
  if (!pops.length) return;
  var shade = document.createElement("div");
  shade.className = "hc-pop-shade";
  shade.hidden = true;
  document.body.appendChild(shade);
  var current = null, opener = null, back = null; // back＝打開前的捲動位置（從連結打開時才有）
  function scrollBack(b) {
    if (b && (Math.abs(window.scrollY - b.y) > 1 || Math.abs(window.scrollX - b.x) > 1)) window.scrollTo({ left: b.x, top: b.y, behavior: "instant" });
  }

  function focusables(p) {
    return [].slice.call(p.querySelectorAll("a[href], button, [tabindex]:not([tabindex='-1'])")).filter(function (el) { return !el.disabled; });
  }
  function open(p, from, scroll) {
    if (current && current !== p) close(true);
    current = p; opener = from || document.activeElement;
    back = from ? { x: window.scrollX, y: window.scrollY } : null;
    p.hidden = false; shade.hidden = false;
    document.documentElement.classList.add("hc-pop-open");
    if (location.hash !== "#" + p.id) history.replaceState(null, "", "#" + p.id);
    scrollBack(back); // 鎖背景捲動不能動到畫面位置
    if (scroll) {
      var r = p.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) p.scrollIntoView({ block: "center", behavior: scroll });
    }
    var x = p.querySelector(".hc-pop-x");
    (x || p).focus({ preventScroll: true });
  }
  function close(keepFocus) {
    if (!current) return;
    var b = back;
    current.hidden = true; shade.hidden = true;
    document.documentElement.classList.remove("hc-pop-open");
    if (location.hash === "#" + current.id) history.replaceState(null, "", location.pathname + location.search);
    current = null;
    if (!keepFocus && opener && opener.focus) opener.focus({ preventScroll: true });
    // 回到打開前的位置（不會跳到頁首）；下一格畫面再確認一次（iOS 解除鎖定後才會跳）
    scrollBack(b);
    if (b) requestAnimationFrame(function () { if (!current) scrollBack(b); });
    opener = null; back = null;
  }
  function byHash() {
    var id = location.hash.slice(1);
    if (!id) return null;
    var p = document.getElementById(id);
    return p && p.classList.contains("hc-pop") ? p : null;
  }

  pops.forEach(function (p) {
    var x = p.querySelector(".hc-pop-x");
    if (x) x.addEventListener("click", function () { close(); });
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (a) {
      var u = new URL(a.getAttribute("href"), location.href);
      var p = u.pathname === location.pathname && u.hash && document.getElementById(u.hash.slice(1));
      if (p && p.classList.contains("hc-pop")) { e.preventDefault(); open(p, a, "smooth"); return; }
    }
    if (current && !current.contains(e.target)) close();
  });
  document.addEventListener("keydown", function (e) {
    if (!current) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key === "Tab") {
      var f = focusables(current);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener("hashchange", function () { var p = byHash(); if (p) open(p, null, "instant"); });
  var start = byHash();
  if (start) {
    // 等版面（縮放、字型）好了再捲到視窗
    var go = function () { open(start, null, "instant"); };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go);
  }
})();
