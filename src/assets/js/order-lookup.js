/* 訂單查詢頁：POST {api.base}/api/public/order-status  { order_no, phone_last4 }
   - 電話末 4 碼只放在送出的內容（POST body）裡，不放網址、不存瀏覽器
   - 網址可帶 ?no=訂單編號 先填好（之後確認信可以放這個連結）
   - 伺服器只回：編號、館別、出發日、狀態（pending／paid／cancelled，退款處理中 sub=refund_processing） */
(function () {
  "use strict";
  var form = document.getElementById("ol-form");
  if (!form) return;
  var en = form.getAttribute("data-lang") === "en";
  var T = en ? {
    status: { pending: "Awaiting payment", paid: "Paid", cancelled: "Cancelled" },
    refund: "Paid (refund in progress)",
    brand: { GI: "Green Island", LD: "Longdong" },
    hint: {
      pending: "Unpaid bookings are held for 48 hours (24 hours if your trip is within 3 days) and then cancelled automatically. Already paid by bank transfer? Send us the last 5 digits of your account on LINE.",
      paid: "See you soon! We'll confirm the ferry and meeting time with you before your trip.",
      refund: "We've received your refund request and will contact you once it's processed.",
      cancelled: "This booking has been cancelled. To book again, please go to the booking page or message us on LINE."
    },
    bad: "Please enter a booking number like GI20261210-0001 and the last 4 digits of your phone.",
    notFound: "We couldn't find this booking. Please check the booking number and the last 4 digits of your phone.",
    limited: "Too many attempts. Please try again in 10 minutes, or message us on LINE.",
    locked: "Too many wrong attempts for this booking, so checking is paused for 24 hours. Please message us on LINE with your booking number.",
    error: "Something went wrong. Please try again later, or message us on LINE.",
    checking: "Checking…", btn: "Check"
  } : {
    status: { pending: "待付款", paid: "已付款", cancelled: "已取消" },
    refund: "已付款（退款處理中）",
    brand: { GI: "綠島館", LD: "龍洞館" },
    hint: {
      pending: "未付款的訂單保留 48 小時（出發日在 3 天內的保留 24 小時），時間到會自動取消。已經匯款了？請傳 LINE 告訴我們匯款帳號後五碼。",
      paid: "期待見到你！出發前我們會跟你確認船班和集合時間。",
      refund: "我們已收到退款申請，處理好會再通知你。",
      cancelled: "這張訂單已取消。要重新預訂，請回預訂頁，或加 LINE 找我們。"
    },
    bad: "請輸入正確的訂單編號（例 GI20261210-0001）和電話末 4 碼。",
    notFound: "查不到這張訂單，請確認訂單編號和電話末 4 碼。",
    limited: "查詢太頻繁，請 10 分鐘後再試，或加 LINE 詢問。",
    locked: "這張訂單輸入錯誤太多次，已暫停查詢 24 小時。請加 LINE 告訴我們訂單編號，我們幫你查。",
    error: "系統忙碌中，請稍後再試，或加 LINE 詢問。",
    checking: "查詢中…", btn: "查詢"
  };

  function base() {
    var el = document.getElementById("avail-config");
    try { return (JSON.parse(el.textContent).base || "").replace(/\/+$/, ""); } catch (e) { return ""; }
  }
  var $ = function (id) { return document.getElementById(id); };
  var no = $("ol-no"), p4 = $("ol-p4"), msg = $("ol-msg"), result = $("ol-result"), btn = form.querySelector(".ol-btn");
  var RE = /^(GI|LD)\d{8}-?\d{4}$/;

  try {
    var q = new URLSearchParams(location.search).get("no");
    if (q && RE.test(q.replace(/\s/g, "").toUpperCase())) no.value = q.replace(/\s/g, "").toUpperCase();
  } catch (e) { /* 舊瀏覽器：不預填 */ }
  p4.addEventListener("input", function () { p4.value = p4.value.replace(/\D/g, "").slice(0, 4); });

  function say(text) { msg.textContent = text; msg.hidden = !text; }
  function show(d) {
    var refund = d.sub === "refund_processing";
    var badge = $("ol-badge");
    badge.textContent = refund ? T.refund : (T.status[d.status] || d.status);
    badge.className = "ol-badge is-" + d.status;
    $("ol-r-no").textContent = d.order_no;
    $("ol-r-brand").textContent = T.brand[d.brand] || d.brand;
    $("ol-r-date").textContent = d.travel_date || "—";
    $("ol-hint").textContent = refund ? T.hint.refund : (T.hint[d.status] || "");
    result.hidden = false;
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    result.hidden = true;
    var orderNo = no.value.replace(/[\s　]/g, "").toUpperCase();
    var last4 = p4.value.trim();
    if (!RE.test(orderNo) || !/^\d{4}$/.test(last4)) { say(T.bad); return; }
    var api = base();
    if (!api) { say(T.error); return; }
    say("");
    btn.disabled = true; btn.textContent = T.checking;
    fetch(api + "/api/public/order-status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ order_no: orderNo, phone_last4: last4 }),
      credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) { return { status: res.status, d: d }; });
    }).then(function (r) {
      if (r.status === 200 && r.d.ok) { show(r.d); p4.value = ""; return; }
      say(r.status === 404 ? T.notFound : r.d.error === "locked" ? T.locked : r.status === 429 ? T.limited : r.status === 400 ? T.bad : T.error);
    }).catch(function () { say(T.error); })
      .then(function () { btn.disabled = false; btn.textContent = T.btn; });
  });
})();
