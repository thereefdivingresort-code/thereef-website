/* 預訂頁第 4 步「線上刷卡」（W06 ①，畫面 Ambre 12/15 看過：保留「改用銀行匯款或 PayPal」、按鈕「線上刷卡付款 NT$ 金額」）
   只在 booking.js／ld-booking.js 的 PAYMENT_LIVE = true 時被呼叫；false 時網站維持「開通中」畫面，這個檔案什麼都不做。
   流程：送單成功（拿到 order_no、pay_token、total、hold_until）→ enhance() 把第 4 步改成 B 畫面
        → 按鈕 POST /api/public/pay → 拿到 PAYUNi 的 action＋fields → 用隱藏表單 POST 過去（卡號只在 PAYUNi 輸入）
        → 付完 PAYUNi 導回 /booking/?pay=ok|fail&order=… → showReturn() 顯示 D 畫面（訂單狀態以 PAYUNi 伺服器通知為準）
   pay_token 只放在這個分頁的 sessionStorage（關掉分頁就沒了），用途只有「付款失敗回來可以再刷一次」。 */
(function (root) {
  "use strict";
  var KEY = "reef-pay";
  function base() {
    var el = document.getElementById("avail-config");
    try { return (JSON.parse(el.textContent).base || "").replace(/\/+$/, ""); } catch (e) { return ""; }
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(n) { return "NT$ " + Number(n || 0).toLocaleString("en-US"); }
  function holdText(iso, en) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var tw = new Date(d.getTime() + 8 * 3600e3), M = tw.getUTCMonth(), D = tw.getUTCDate();
    var hm = String(tw.getUTCHours()).padStart(2, "0") + ":" + String(tw.getUTCMinutes()).padStart(2, "0");
    if (en) return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][M] + " " + D + ", " + hm + " (Taiwan time)";
    return (M + 1) + "/" + D + "（" + "日一二三四五六".charAt(tw.getUTCDay()) + "）" + hm;
  }
  function save(o) { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* 無痕模式等：只是不能「回來再刷」 */ } }
  function load() { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { return null; } }

  function T(en, ld) {
    return en ? {
      intro: "Your booking is reserved. Please pay before the hold time ends. Prices are in New Taiwan Dollars (NT$).",
      no: "Booking number", amt: "Amount due", hold: "Held until",
      btn: "Pay by card", going: "Opening the payment page…", retry: "Try again",
      safe: "You will go to the secure payment page of <b>PAYUNi</b>. You enter your card number only there; The Reef never sees or stores it. After paying you come back here, and a confirmation email is sent to you.",
      rule: "Unpaid bookings are held for 48 hours (24 hours if your trip is within 3 days), then cancelled automatically.",
      alt: "＋ Pay by bank transfer or PayPal instead",
      wait: "Please don't close this page or press again.",
      fail: "The payment page didn't open. Your booking is still held. Please try again; if it still doesn't work, message us on LINE with your booking number.",
      closed: "This booking can no longer be paid: it may already be paid, or it passed its hold time and was cancelled (spots released). Please message us on LINE with your booking number and we'll check.",
      okH: "Payment received — you're booked!", okP: "A confirmation email with your booking details and payment record is on its way. Before your trip we'll confirm the ferry and meeting time with you by phone or LINE.",
      noH: "The payment didn't go through.", noP: "Your booking is still held. You can try again or use another card.",
      noP2: "Your booking is still held. To pay again, message us on LINE with your booking number.",
      again: "Pay by card again"
    } : {
      intro: (ld ? "龍洞館訂單已成立" : "訂單已成立") + "，請在保留時間內完成付款。",
      no: "訂單編號", amt: "應付金額", hold: "保留到",
      btn: "線上刷卡付款", going: "正在前往付款頁…", retry: "再試一次",
      safe: "按下後會前往 <b>PAYUNi 統一金流</b>的安全付款頁。卡號只在 PAYUNi 輸入，綠芙網站不會看到、也不會保存。付款完成會自動回到這一頁，確認信寄到你填的 Email。",
      rule: "未付款的訂單保留 48 小時（出發日在 3 天內的保留 24 小時），時間到會自動取消。",
      alt: "＋ 改用銀行匯款或 PayPal",
      wait: "請不要關閉這個頁面，也不要重複按。",
      fail: "付款頁沒有開啟成功，訂單還保留著。請再按一次；還是不行，請加 LINE 告訴我們訂單編號。",
      closed: "這張訂單已經不能再付款：可能已經付過款，或超過保留時間被自動取消（名額已釋出）。請加 LINE 告訴我們訂單編號，我們幫你確認。",
      okH: "付款成功，預訂完成！", okP: "確認信已寄到你填的 Email，裡面有訂單明細和付款紀錄。出發前我們會用電話或 LINE 跟你確認" + (ld ? "集合時間和地點" : "船班和集合時間") + "。",
      noH: "這次付款沒有完成。", noP: "訂單還保留著，可以再試一次或換一張卡。",
      noP2: "訂單還保留著。要再付款，請加 LINE 告訴我們訂單編號。",
      again: "再刷一次"
    };
  }

  // 按鈕：POST /api/public/pay → 隱藏表單送到 PAYUNi
  function startPay(o, btn, msgEl, t) {
    var label = btn.innerHTML;
    btn.disabled = true; btn.textContent = t.going;
    msgEl.hidden = false; msgEl.className = "bk-paymsg bk-payhint"; msgEl.textContent = t.wait;
    fetch(base() + "/api/public/pay", {
      method: "POST", headers: { "content-type": "application/json" }, credentials: "omit",
      body: JSON.stringify({ order_no: o.order_no, pay_token: o.pay_token })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; });
    }).then(function (r) {
      if (r.status === 200 && r.j.ok && /^https:\/\//.test(r.j.action || "") && r.j.fields) {
        var f = document.createElement("form");
        f.method = "POST"; f.action = r.j.action; f.style.display = "none";
        Object.keys(r.j.fields).forEach(function (k) {
          var i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = r.j.fields[k]; f.appendChild(i);
        });
        document.body.appendChild(f);
        f.submit();
        return;
      }
      throw r;
    }).catch(function (r) {
      var closed = r && r.status === 409;
      msgEl.className = "bk-paymsg bk-payerr" + (closed ? " is-closed" : "");
      msgEl.textContent = closed ? t.closed : t.fail;
      btn.disabled = closed; btn.hidden = closed;
      btn.innerHTML = label.replace(t.btn, t.retry);
    });
  }

  function button(o, t, text) {
    return '<button type="button" class="bk-paybtn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>' +
      esc(text) + "　" + money(o.total) + "</button>";
  }

  // 第 4 步改成 B 畫面。view＝data-step="4" 那一塊；o＝送單回傳＋brand
  function enhance(view, o, opts) {
    if (!view || !o || !o.order_no || !o.pay_token) return;
    var en = !!opts.en, t = T(en, o.brand === "LD");
    save({ order_no: o.order_no, pay_token: o.pay_token, total: o.total, hold_until: o.hold_until, brand: o.brand });
    var card = view.querySelector(".bk-stepcard");
    if (!card) return;
    var box = card.querySelector(".bk-online");
    if (!box) {
      // 原本的匯款／PayPal 說明收進「改用銀行匯款或 PayPal」（Ambre 12/15：保留）
      var h = card.querySelector(".bk-title");
      var intro = card.querySelector(".bk-intro");
      if (intro) intro.hidden = true;
      var alt = document.createElement("details");
      alt.className = "bk-alt";
      alt.innerHTML = "<summary>" + esc(t.alt) + "</summary>";
      Array.prototype.slice.call(card.children).forEach(function (el) {
        if (el !== h && el !== intro) alt.appendChild(el);
      });
      box = document.createElement("div");
      box.className = "bk-online";
      card.appendChild(box);
      card.appendChild(alt);
      // 「付款完成之後」那張卡的「付款方式」：刷卡已開通
      view.querySelectorAll(".bk-info > div").forEach(function (d) {
        var h3 = d.querySelector("h3"), p = d.querySelector("p");
        if (h3 && p && /^(付款方式|Payment)/.test(h3.textContent.trim())) {
          p.textContent = en ? "Card (PAYUNi), bank transfer or PayPal." : "線上刷卡（PAYUNi 統一金流）、銀行匯款、PayPal。";
        }
      });
    }
    box.innerHTML =
      '<p class="bk-intro">' + esc(t.intro) + "</p>" +
      '<div class="bk-payorder">' +
        "<div><span>" + esc(t.no) + "</span><b>" + esc(o.order_no) + "</b></div>" +
        "<div><span>" + esc(t.amt) + "</span><b>" + esc(money(o.total)) + "</b></div>" +
        "<div><span>" + esc(t.hold) + "</span><b>" + esc(holdText(o.hold_until, en)) + "</b></div>" +
      "</div>" + button(o, t, t.btn) +
      '<p class="bk-paymsg bk-payhint" role="status" aria-live="polite" hidden></p>' +
      '<p class="bk-paysmall">' + t.safe + "</p>" +
      '<p class="bk-paysmall">' + esc(t.rule) + "</p>";
    var btn = box.querySelector(".bk-paybtn"), m = box.querySelector(".bk-paymsg");
    btn.addEventListener("click", function () { startPay(o, btn, m, t); });
  }

  // 從 PAYUNi 導回：?pay=ok|fail&order=…。before＝要插在哪個元素前面
  function showReturn(before, opts) {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return false; }
    var pay = q.get("pay"), no = q.get("order") || "";
    if (pay !== "ok" && pay !== "fail") return false;
    if (!/^(GI|LD)\d{8}-\d{4}$/.test(no)) no = "";
    var en = !!opts.en, t = T(en, no.indexOf("LD") === 0 || opts.brand === "LD");
    var saved = load();
    var mine = saved && saved.order_no === no ? saved : null;
    var sec = document.createElement("section");
    sec.className = "bk-card bk-payreturn";
    sec.setAttribute("role", "status");
    if (pay === "ok") {
      sec.innerHTML = '<div class="bk-success"><span class="bk-success-check" aria-hidden="true">✓</span><div>' +
        '<p class="bk-success-h">' + esc(t.okH) + "</p>" +
        (no ? '<p class="bk-muted">' + esc(t.no) + "　<b>" + esc(no) + "</b></p>" : "") +
        "<p>" + esc(t.okP) + "</p></div></div>";
      try { sessionStorage.removeItem(KEY); } catch (e) { /* 沒差 */ }
    } else {
      sec.innerHTML = '<p class="bk-paymsg bk-payerr"><b>' + esc(t.noH) + "</b> " +
        (no ? esc(t.no) + " " + esc(no) + "。 " : "") + esc(mine ? t.noP : t.noP2) + "</p>" +
        (mine ? button(mine, t, t.again) + '<p class="bk-paymsg bk-payhint" role="status" aria-live="polite" hidden></p>' : "");
      if (mine) {
        var btn = sec.querySelector(".bk-paybtn"), m = sec.querySelector(".bk-paymsg.bk-payhint");
        btn.addEventListener("click", function () { startPay(mine, btn, m, t); });
      }
    }
    before.parentNode.insertBefore(sec, before);
    try { history.replaceState(null, "", location.pathname); } catch (e) { /* 舊瀏覽器 */ }
    return true;
  }

  var api = { enhance: enhance, showReturn: showReturn, holdText: holdText };
  root.ReefPay = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
