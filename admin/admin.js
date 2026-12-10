/* 綠芙後台（B 極簡帳本）。所有資料都經 esc() 轉義後才放進畫面；沒有內嵌事件，全部用事件代理。 */
(() => {
  "use strict";
  const app = document.getElementById("app");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => (n == null ? "—" : "NT$ " + Number(n).toLocaleString("en-US"));
  const STATUS = { pending: "待付款", paid: "已付款", reschedule: "改期申請", refund_req: "退款申請", refunded: "已退款", completed: "已完成", cancelled: "已取消" };
  const HALL = { GI: "綠島館", LD: "龍洞館" };
  const METHOD = { transfer: "匯款", paypal: "PayPal", payuni: "PAYUNi" };
  const PERM = {
    view_orders: "看訂單", manage_orders: "確認收款、改期、退款", edit_prices: "改價格與課程（目前價格唯讀）",
    edit_slots: "設定名額／梯次", view_reports: "看營收與來源、匯出 CSV", manage_members: "管理成員與權限",
  };
  const NAV = [["dash", "總覽"], ["orders", "訂單列表"], ["slots", "名額／梯次"], ["prices", "價格與課程"], ["perm", "權限設定"]];

  let cfg = { googleClientId: "", configured: false };
  let me = null;
  let brand = "all";
  let ordStatus = "all";
  let draft = {};      // 名額頁：梯次 id → 修改中的額度
  let armed = false;   // 名額頁：已按過一次「儲存」，等第二次確認
  let sessionsCache = [];
  let pricesCache = null;

  const can = (p) => !!me && me.perms.includes(p);
  const tag = (s) => `<span class="tag s-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
  // 客人在預訂頁填的保險／名單資料（orders.details，JSON）；全部 esc() 後才顯示
  const detailRows = (o) => {
    let d = null;
    try { d = o.details ? JSON.parse(o.details) : null; } catch { d = null; }
    if (!d) return "";
    const others = Array.isArray(d.others) ? d.others : [];
    return `<dt>聯絡人生日</dt><dd class="num">${esc(d.birthday || "—")}</dd>` +
      `<dt>緊急聯絡人</dt><dd>${esc((d.emergency && d.emergency.name) || "—")}　${esc((d.emergency && d.emergency.phone) || "")}</dd>` +
      `<dt>其他參加者</dt><dd>${others.length ? others.map((p) => esc(p.name) + "（" + esc(p.birthday) + "）").join("<br>") : "—"}</dd>`;
  };
  const hall = (h) => `<span class="hall">${esc(HALL[h] || h)}</span>`;
  const qs = () => (brand === "all" ? "" : "?brand=" + brand);
  const dt = (iso) => (iso ? new Date(iso).toLocaleString("zh-TW", { hour12: false, timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

  async function api(method, path, body) {
    const res = await fetch(path, {
      method, credentials: "same-origin",
      headers: { "x-requested-with": "thereef-admin", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { /* 非 JSON */ }
    if (res.status === 401 && path !== "/api/auth/google") { me = null; await renderLogin(); throw Object.assign(new Error("請先登入"), { silent: true }); }
    if (!res.ok) throw Object.assign(new Error((data && data.message) || "發生錯誤，請稍後再試"), { code: data && data.error, status: res.status });
    return data;
  }

  function flash(text, isErr) {
    let el = document.getElementById("flash");
    if (!el) return;
    el.innerHTML = text ? `<div class="msg${isErr ? " err" : ""}" role="status">${esc(text)}</div>` : "";
    if (text) el.scrollIntoView({ block: "nearest" });
  }
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (!e.silent) flash(e.message, true); } };

  // ---------- 登入 ----------
  function loadGsi() {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.id) return resolve();
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = resolve; s.onerror = () => reject(new Error("無法載入 Google 登入"));
      document.head.appendChild(s);
    });
  }
  async function renderLogin(message) {
    app.innerHTML = `<main class="login"><h1>綠芙後台</h1>
      <p class="mini">請用已加入名單的 Google 帳號登入。</p>
      <div id="flash">${message ? `<div class="msg err">${esc(message)}</div>` : ""}</div>
      ${cfg.configured ? '<div id="gbtn"></div>' : '<div class="msg err">登入尚未啟用：還缺 Google 登入設定或系統金鑰，請聯絡管理者。</div>'}</main>`;
    if (!cfg.configured) return;
    try {
      await loadGsi();
      window.google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: guard(onCredential), auto_select: false });
      window.google.accounts.id.renderButton(document.getElementById("gbtn"), { theme: "outline", size: "large", text: "signin_with", locale: "zh-TW" });
    } catch (e) { flash(e.message, true); }
  }
  async function onCredential(resp) {
    const r = await api("POST", "/api/auth/google", { credential: resp.credential });
    me = r.member;
    boot();
  }

  // ---------- 外框 ----------
  function shell() {
    const route = (location.hash.replace(/^#\/?/, "") || "dash").split("/")[0];
    const items = NAV.filter(([k]) => k !== "perm" || can("manage_members"));
    const locked = !!me.brandScope;
    app.innerHTML = `<div class="shell"><aside class="side"><div class="brand">綠芙 The Reef<small>後台</small></div>
      ${items.map(([k, t]) => `<a class="nav" href="#/${k}" ${route === k || (route === "order" && k === "orders") ? 'aria-current="page"' : ""}>${t}</a>`).join("")}
      <div class="me"><b>${esc(me.name || me.email)}</b>${me.name ? esc(me.email) + "<br>" : ""}${esc(roleLabel(me.role))}${locked ? "｜只看" + esc(HALL[me.brandScope]) : ""}
      <br><button class="btn ghost sm" type="button" data-action="logout">登出</button></div></aside>
      <div class="main"><div class="mh"><h1 id="vt"></h1>
      <div class="seg" role="group" aria-label="館別">${[["all", "全部"], ["GI", "綠島館"], ["LD", "龍洞館"]].map(([k, t]) =>
        `<button type="button" data-action="brand" data-b="${k}" aria-pressed="${brand === k}" ${locked && k !== me.brandScope ? "disabled" : ""}>${t}</button>`).join("")}</div></div>
      <div id="flash"></div><div id="view"></div></div></div>`;
  }
  const ROLE_LABEL = {};
  const roleLabel = (r) => ROLE_LABEL[r] || { owner: "擁有者", manager: "館長", counter: "櫃台", viewer: "檢視者" }[r] || r;
  const setTitle = (t) => { const el = document.getElementById("vt"); if (el) el.textContent = t; document.title = t + "｜綠芙後台"; };
  const view = (html) => { document.getElementById("view").innerHTML = html; };

  // ---------- 總覽 ----------
  async function vDash() {
    setTitle("總覽");
    const d = await api("GET", "/api/dashboard" + qs());
    const mx = Math.max(1, ...d.sources.map((s) => s.n));
    view(`<div class="kpis">
      <div class="card kpi"><div class="l">本月訂單金額</div><div class="v">${fmt(d.monthAmount)}</div><div class="d">${d.monthCount} 筆訂單</div></div>
      <div class="card kpi"><div class="l">待確認付款</div><div class="v">${d.waiting} 筆</div><div class="d">匯款／PayPal 需人工對帳</div></div>
      <div class="card kpi"><div class="l">本週出發人數</div><div class="v">${d.weekPax} 人</div><div class="d">${esc(d.weekRange[0])} – ${esc(d.weekRange[1])}</div></div>
      <div class="card kpi"><div class="l">改期／退款申請</div><div class="v">${d.requests} 筆</div><div class="d">停航由人工處理</div></div></div>
      <div class="g2"><div class="card"><div class="mh"><b>最新訂單</b><span class="mini">點一列看明細</span></div>
      <div class="scroll"><table class="stack"><tbody>${d.latest.length ? d.latest.map((o) => `<tr class="click" tabindex="0" data-open="${o.id}"><td data-l="編號" class="num">${esc(o.order_no)}</td><td data-l="訂購人">${esc(o.contact_name)}</td><td data-l="金額" class="num r">${fmt(o.total_amount)}</td><td data-l="狀態">${tag(o.status)}</td></tr>`).join("") : '<tr><td class="mini">還沒有訂單</td></tr>'}</tbody></table></div></div>
      <div class="card"><b>訂單來源（本月）</b><div style="display:grid;gap:10px;margin-top:12px">${d.sources.length ? d.sources.map((s) =>
        `<div style="display:grid;grid-template-columns:6.5em minmax(0,1fr) 2em;gap:8px;align-items:center"><span class="num">${esc(s.source)}</span><div class="bar"><i style="width:${(s.n / mx) * 100}%"></i></div><span class="num r">${s.n}</span></div>`).join("") : '<span class="mini">本月還沒有訂單</span>'}</div>
      <p class="mini" style="margin:12px 0 0">來源編碼由訂單網址帶入，例如 IG 置頂貼文連結帶 IG-PIN。</p></div></div>`);
  }

  // ---------- 訂單列表 ----------
  async function vOrders() {
    setTitle("訂單列表");
    const d = await api("GET", "/api/orders" + qs());
    const want = { all: null, pending: ["pending"], paid: ["paid"], req: ["reschedule", "refund_req"] }[ordStatus];
    const L = d.orders.filter((o) => !want || want.includes(o.status));
    view(`<div class="card"><div class="mh" style="margin-bottom:10px"><div class="seg" role="group" aria-label="狀態">
      ${[["all", "全部"], ["pending", "待付款"], ["paid", "已付款"], ["req", "改期／退款"]].map(([k, t]) => `<button type="button" data-action="ordstatus" data-s="${k}" aria-pressed="${ordStatus === k}">${t}</button>`).join("")}</div>
      ${can("view_reports") ? `<a class="btn ghost" href="/api/orders.csv${qs()}" download>匯出 CSV</a>` : ""}</div>
      <div class="scroll"><table class="stack"><thead><tr><th>訂單編號</th><th>館別</th><th>訂購人</th><th>出發日期</th><th>項目</th><th>來源</th><th class="r">金額</th><th>狀態</th></tr></thead><tbody>
      ${L.length ? L.map((o) => `<tr class="click" tabindex="0" data-open="${o.id}"><td data-l="訂單編號" class="num">${esc(o.order_no)}</td><td data-l="館別">${hall(o.brand)}</td><td data-l="訂購人">${esc(o.contact_name)}</td><td data-l="出發日期" class="num">${esc(o.travel_date || "—")}</td><td data-l="項目">${esc(o.items || "—")}</td><td data-l="來源" class="num">${esc(o.source || "—")}</td><td data-l="金額" class="num r">${fmt(o.total_amount)}</td><td data-l="狀態">${tag(o.status)}</td></tr>`).join("") : '<tr><td colspan="8" class="mini">沒有符合的訂單</td></tr>'}
      </tbody></table></div></div>`);
  }

  // ---------- 訂單明細 ----------
  async function vOrder(id) {
    setTitle("訂單明細");
    const d = await api("GET", "/api/orders/" + encodeURIComponent(id));
    const o = d.order;
    const done = o.status === "cancelled" || o.status === "refunded";
    const acts = can("manage_orders") && !done ? `<div class="row">
      <button class="btn" type="button" data-action="status" data-id="${o.id}" data-to="paid">確認收款</button>
      <button class="btn ghost" type="button" data-action="status" data-id="${o.id}" data-to="reschedule">改期申請</button>
      <button class="btn ghost" type="button" data-action="status" data-id="${o.id}" data-to="refund_req">退款申請</button>
      <button class="btn ghost" type="button" data-action="status" data-id="${o.id}" data-to="completed">標記完成</button>
      <button class="btn danger" type="button" data-action="status" data-id="${o.id}" data-to="refunded">已退款</button>
      <button class="btn danger" type="button" data-action="status" data-id="${o.id}" data-to="cancelled">取消訂單</button></div>
      <p class="mini" style="margin:0">「已退款」「取消訂單」會把名額還給梯次，之後不能再改狀態。</p>` : done ? '<p class="mini" style="margin:0">這筆訂單已結案，不能再改狀態。</p>' : '<p class="mini" style="margin:0">你的角色只能查看。</p>';
    view(`<p><a href="#/orders">← 回訂單列表</a></p><div class="g2"><div class="card">
      <div class="mh"><b class="num">${esc(o.order_no)}</b>${tag(o.status)}</div>
      <dl class="kv" style="margin-top:12px"><dt>館別</dt><dd>${hall(o.brand)}</dd><dt>訂購人</dt><dd>${esc(o.contact_name)}</dd><dt>電話</dt><dd>${esc(o.contact_phone || "—")}</dd>
      <dt>Email</dt><dd>${esc(o.contact_email)}</dd><dt>LINE</dt><dd>${esc(o.contact_line_id || "—")}</dd><dt>出發日期</dt><dd class="num">${esc(o.travel_date || "—")}</dd>
      <dt>人數</dt><dd>${o.pax} 人</dd><dt>來源編碼</dt><dd class="num">${esc(o.source || "—")}</dd>
      <dt>付款方式</dt><dd>${esc(METHOD[o.payment_method] || "—")}${o.bank_last5 ? "（末五碼 " + esc(o.bank_last5) + "）" : ""}</dd><dt>備註</dt><dd>${esc(o.note || "—")}</dd>${detailRows(o)}</dl>
      <div class="scroll" style="margin-top:14px"><table><thead><tr><th>品項</th><th class="r">單價</th><th class="r">數量</th><th class="r">小計</th></tr></thead><tbody>
      ${d.items.map((i) => `<tr><td>${esc(i.item_name)}</td><td class="num r">${fmt(i.unit_price)}</td><td class="num r">${i.quantity}</td><td class="num r">${fmt(i.line_total)}</td></tr>`).join("")}
      <tr><td colspan="3"><b>合計</b></td><td class="num r"><b>${fmt(o.total_amount)}</b></td></tr></tbody></table></div></div>
      <div class="card" style="display:grid;gap:14px;align-content:start"><b>處理</b>${acts}<b>紀錄</b>
      <ul class="timeline">${d.events.map((e) => `<li><span class="num mini">${dt(e.at)}</span><span>${esc(e.text)}<span class="mini">${e.actor && e.actor !== "system" ? "（" + esc(e.actor) + "）" : ""}</span></span></li>`).join("") || '<li class="mini">還沒有紀錄</li>'}</ul>
      ${can("manage_orders") ? `<form data-form="note" data-id="${o.id}" class="row"><input name="text" maxlength="500" placeholder="加一則備註" aria-label="備註" style="flex:1"><button class="btn ghost" type="submit">加備註</button></form>` : ""}
      <p class="mini" style="margin:0">付款方式：目前是匯款／PayPal 人工對帳；PAYUNi 開通後改自動回寫「已付款」。</p></div></div>`);
  }

  function statusDialog(id, to) {
    const dlg = document.createElement("dialog");
    dlg.innerHTML = `<form method="dialog" data-form="status"><b>${esc(STATUS[to])}</b>
      ${to === "paid" ? `<label class="mini">付款方式<br><select name="payment_method"><option value="transfer">匯款</option><option value="paypal">PayPal</option></select></label>
      <label class="mini">匯款末五碼（可不填）<br><input name="bank_last5" inputmode="numeric" maxlength="5" pattern="\\d{5}"></label>` : ""}
      ${to === "cancelled" || to === "refunded" ? '<p class="msg err" style="margin:0">這會把名額還給梯次，而且之後不能再改這筆訂單的狀態。</p>' : ""}
      <label class="mini">備註（可不填）<br><textarea name="note" rows="2" maxlength="500" style="width:100%"></textarea></label>
      <div class="row" style="justify-content:flex-end"><button class="btn ghost" value="cancel" type="button" data-action="dlgclose">取消</button><button class="btn" type="submit">確認改成「${esc(STATUS[to])}」</button></div></form>`;
    dlg.dataset.id = id; dlg.dataset.to = to;
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.showModal();
  }

  // ---------- 名額／梯次 ----------
  async function getPrices() {
    if (!pricesCache) pricesCache = await api("GET", "/api/prices");
    return pricesCache;
  }
  async function vSlots(keepDraft) {
    setTitle("名額／梯次");
    const [d, pr] = await Promise.all([api("GET", "/api/sessions" + qs()), getPrices()]);
    sessionsCache = d.sessions;
    if (!keepDraft) { draft = {}; armed = false; }
    const changed = sessionsCache.filter((s) => draft[s.id] !== undefined && draft[s.id] !== s.capacity);
    const items = pr.groups.flatMap((g) => g.items.map((i) => ({ id: i.id, name: i.name })));
    const edit = can("edit_slots");
    const scope = me.brandScope;
    view(`<div class="card"><div class="mh" style="margin-bottom:10px"><b>梯次與名額</b><span class="mini">額度不能低於已訂人數</span></div>
      <div class="scroll"><table class="stack"><thead><tr><th>梯次</th><th>館別</th><th>日期</th><th>時段</th><th>已訂</th><th>額度${edit ? "（可改）" : ""}</th><th>預訂頁</th></tr></thead><tbody>
      ${sessionsCache.length ? sessionsCache.map((s) => { const cap = draft[s.id] ?? s.capacity; const full = s.reserved >= cap;
        return `<tr><td data-l="梯次">${esc(s.title)}<div class="mini num">${esc(s.item_code)}</div></td><td data-l="館別">${hall(s.brand)}</td><td data-l="日期" class="num">${esc(s.start_date)}${s.end_date ? "–" + esc(s.end_date.slice(5)) : ""}</td><td data-l="時段" class="num">${esc(s.start_time || "—")}</td>
        <td data-l="已訂"><div style="display:flex;gap:8px;align-items:center;min-width:110px"><div class="bar" style="flex:1"><i class="${full ? "full" : ""}" style="width:${cap ? Math.min(100, (s.reserved / cap) * 100) : 100}%"></i></div><span class="num">${s.reserved}/${cap}</span></div></td>
        <td data-l="額度">${edit ? `<input class="q num" type="number" min="${s.reserved}" max="999" step="1" value="${cap}" data-q="${s.id}" aria-label="${esc(s.title)} ${esc(s.start_date)} 額度"${cap !== s.capacity ? ' style="border-color:var(--acc)"' : ""}>` : `<span class="num">${cap}</span>`}</td>
        <td data-l="預訂頁">${edit ? `<button class="btn ghost sm" type="button" data-action="toggle" data-id="${s.id}" data-open="${s.is_open ? 0 : 1}">${s.is_open ? (full ? "已額滿（關閉）" : "開放中，按此關閉") : "已關閉，按此開放"}</button>` : esc(s.is_open ? "開放" : "關閉")}</td></tr>`; }).join("")
        : '<tr><td colspan="7" class="mini">還沒有梯次。用下方「新增梯次」建立。</td></tr>'}</tbody></table></div>
      ${edit ? `<div class="row" style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px"><span class="mini" id="dirtyNote">${changed.length ? `有 ${changed.length} 個梯次改了額度，尚未儲存` : "沒有未儲存的修改"}</span>
        <button class="btn" type="button" data-action="saveslots" ${changed.length ? "" : "disabled"}>${armed ? "確認儲存" : "儲存全部修改"}</button>
        <button class="btn ghost" type="button" data-action="undoslots" ${changed.length ? "" : "disabled"}>還原</button></div>
        ${armed && changed.length ? `<p class="msg" id="confirmNote" style="margin:10px 0 0">確認要儲存這些修改？${changed.map((s) => esc(`${s.title} ${s.start_date}：${s.capacity} → ${draft[s.id]}`)).join("；")}。再按一次「確認儲存」才會更新網站。</p>` : ""}
        <p class="mini" style="margin:12px 0 0">改額度不會立刻生效，要按「儲存全部修改」並再確認一次；額滿的梯次預訂頁會自動關閉。</p>` : ""}</div>
      ${edit ? `<details class="card"><summary><b>新增梯次</b></summary><form data-form="newslot" class="form" style="margin-top:12px">
        <label>館別<select name="brand" required>${["GI", "LD"].filter((b) => !scope || b === scope).map((b) => `<option value="${b}">${HALL[b]}</option>`).join("")}</select></label>
        <label>項目<select name="item_code" required>${items.map((i) => `<option value="${esc(i.id)}" data-name="${esc(i.name)}">${esc(i.name)}</option>`).join("")}</select></label>
        <label>顯示名稱<input name="title" required maxlength="80"></label>
        <label>開始日期<input name="start_date" type="date" required></label>
        <label>結束日期（可不填）<input name="end_date" type="date"></label>
        <label>時段（可不填）<input name="start_time" type="time"></label>
        <label>額度（人）<input name="capacity" type="number" min="0" max="999" step="1" required value="8"></label>
        <button class="btn" type="submit">新增</button></form></details>` : ""}`);
    const sel = document.querySelector('[data-form="newslot"] [name=item_code]');
    const titleIn = document.querySelector('[data-form="newslot"] [name=title]');
    if (sel && titleIn) { titleIn.value = sel.selectedOptions[0].dataset.name; sel.addEventListener("change", () => { titleIn.value = sel.selectedOptions[0].dataset.name; }); }
  }

  function refreshDirty() {
    const changed = sessionsCache.filter((s) => draft[s.id] !== undefined && draft[s.id] !== s.capacity);
    const note = document.getElementById("dirtyNote");
    if (note) note.textContent = changed.length ? `有 ${changed.length} 個梯次改了額度，尚未儲存` : "沒有未儲存的修改";
    document.querySelectorAll('[data-action="saveslots"],[data-action="undoslots"]').forEach((b) => { b.disabled = !changed.length; });
    const sv = document.querySelector('[data-action="saveslots"]');
    if (sv) sv.textContent = "儲存全部修改";
    const conf = document.getElementById("confirmNote");
    if (conf) conf.remove();
  }

  // ---------- 價格與課程（唯讀） ----------
  async function vPrices() {
    setTitle("價格與課程");
    const p = await getPrices();
    const priceText = (i) => i.tierNote || (i.method === "pair" ? `雙人每人 ${fmt(i.price)}／單人 ${fmt(i.single)}` : fmt(i.price));
    view(`<div class="card"><div class="mh" style="margin-bottom:10px"><b>價目（兩館目前同價）</b><span class="mini">同步時間 ${esc(p.syncedAt || "—")}</span></div>
      <div class="scroll"><table class="stack"><thead><tr><th>項目</th><th>計價單位</th><th>價格</th></tr></thead><tbody>
      ${p.groups.map((g) => `<tr class="grp"><td colspan="3">${esc(g.name)}</td></tr>` + g.items.map((i) => `<tr><td data-l="項目">${esc(i.name)}</td><td data-l="計價單位" class="mini">${esc(i.unit || "")}</td><td data-l="價格" class="num">${esc(priceText(i))}</td></tr>`).join("")).join("")}</tbody></table></div>
      <p class="msg" style="margin:12px 0 0">目前這頁是唯讀。價格仍由 Google Sheet 主檔 → 網站 prices.json →「npm test」驗算後上線；後台直接改價格要另外決定（需要讓後台有權限寫入網站檔案）。</p></div>`);
  }

  // ---------- 權限設定 ----------
  async function vPerm() {
    setTitle("權限設定");
    const d = await api("GET", "/api/members");
    d.roles.forEach((r) => { ROLE_LABEL[r.code] = r.label; });
    const perms = Object.keys(PERM);
    const roleOpts = (cur) => d.roles.map((r) => `<option value="${esc(r.code)}" ${r.code === cur ? "selected" : ""}>${esc(r.label)}</option>`).join("");
    const scopeOpts = (cur) => [["", "兩館"], ["GI", "只看綠島館"], ["LD", "只看龍洞館"]].map(([k, t]) => `<option value="${k}" ${(cur || "") === k ? "selected" : ""}>${t}</option>`).join("");
    view(`<div class="card"><b>角色與權限</b><span class="mini">（角色名稱依 B 定稿提案，待 Ambre 確認）</span>
      <div class="scroll" style="margin-top:10px"><table class="perm"><thead><tr><th>可以做的事</th>${d.roles.map((r) => `<th>${esc(r.label)}</th>`).join("")}</tr></thead><tbody>
      ${perms.map((p) => `<tr><td>${esc(PERM[p])}</td>${d.roles.map((r) => `<td>${r.perms.includes(p) ? '<span class="yes">✓</span>' : '<span class="no">—</span>'}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>
      <div class="card"><b>成員</b><div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Email</th><th>角色</th><th>可看的館</th><th>狀態</th><th>上次登入</th></tr></thead><tbody>
      ${d.members.map((m) => `<tr><td data-l="Email">${esc(m.email)}${m.display_name ? `<div class="mini">${esc(m.display_name)}</div>` : ""}</td>
        <td data-l="角色"><select data-member="${m.id}" data-field="role" aria-label="${esc(m.email)} 角色">${roleOpts(m.role)}</select></td>
        <td data-l="可看的館"><select data-member="${m.id}" data-field="brand_scope" aria-label="${esc(m.email)} 可看的館">${scopeOpts(m.brand_scope)}</select></td>
        <td data-l="狀態"><button class="btn ${m.is_active ? "ghost" : ""} sm" type="button" data-action="active" data-id="${m.id}" data-to="${m.is_active ? 0 : 1}">${m.is_active ? "啟用中（按此停用）" : "已停用（按此啟用）"}</button></td>
        <td data-l="上次登入" class="num mini">${dt(m.last_login_at)}</td></tr>`).join("")}</tbody></table></div>
      <p class="mini" style="margin:12px 0 0">成員用 Gmail 登入，密碼與兩步驟驗證由 Google 處理；後台只檢查 email 是否在名單內。停用後立刻不能再用。</p></div>
      <details class="card"><summary><b>加入成員</b></summary><form data-form="newmember" class="form" style="margin-top:12px">
        <label>Gmail／Google 帳號 email<input name="email" type="email" required maxlength="120" autocomplete="off"></label>
        <label>名稱（可不填）<input name="display_name" maxlength="40"></label>
        <label>角色<select name="role">${roleOpts("counter")}</select></label>
        <label>可看的館<select name="brand_scope">${scopeOpts("")}</select></label>
        <button class="btn" type="submit">加入</button></form></details>`);
  }

  // ---------- 路由 ----------
  async function route() {
    if (!me) return;
    shell();
    const parts = (location.hash.replace(/^#\/?/, "") || "dash").split("/");
    try {
      if (parts[0] === "order" && parts[1]) await vOrder(parts[1]);
      else if (parts[0] === "orders") await vOrders();
      else if (parts[0] === "slots") await vSlots();
      else if (parts[0] === "prices") await vPrices();
      else if (parts[0] === "perm" && can("manage_members")) await vPerm();
      else await vDash();
    } catch (e) { if (!e.silent) flash(e.message, true); }
  }

  // ---------- 事件 ----------
  app.addEventListener("click", guard(async (e) => {
    const row = e.target.closest("[data-open]");
    if (row && row.tagName === "TR") { location.hash = "#/order/" + row.dataset.open; return; }
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const a = b.dataset.action;
    if (a === "saveslots" || a === "undoslots") flash("");
    if (a === "logout") { await api("POST", "/api/auth/logout"); me = null; if (window.google && window.google.accounts) window.google.accounts.id.disableAutoSelect(); await renderLogin(); }
    else if (a === "brand") { brand = b.dataset.b; await route(); }
    else if (a === "ordstatus") { ordStatus = b.dataset.s; await route(); }
    else if (a === "status") statusDialog(b.dataset.id, b.dataset.to);
    else if (a === "dlgclose") b.closest("dialog").close();
    else if (a === "toggle") { await api("POST", `/api/sessions/${b.dataset.id}/open`, { is_open: b.dataset.open === "1" }); await vSlots(true); flash("已更新預訂頁開放狀態"); }
    else if (a === "undoslots") { draft = {}; armed = false; await vSlots(true); }
    else if (a === "saveslots") {
      const changes = sessionsCache.filter((s) => draft[s.id] !== undefined && draft[s.id] !== s.capacity).map((s) => ({ id: s.id, capacity: draft[s.id] }));
      if (!changes.length) return;
      if (!armed) { armed = true; await vSlots(true); return; }
      await api("PUT", "/api/sessions/capacity", { changes, confirm: true });
      draft = {}; armed = false; await vSlots(); flash(`已儲存 ${changes.length} 個梯次的額度`);
    }
    else if (a === "active") {
      if (!confirm(b.dataset.to === "1" ? "確定要啟用這位成員？" : "確定要停用這位成員？停用後立刻不能登入。")) return;
      await api("PATCH", "/api/members/" + b.dataset.id, { is_active: b.dataset.to === "1" }); await vPerm(); flash("已更新");
    }
  }));
  app.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("tr.click")) { e.preventDefault(); location.hash = "#/order/" + e.target.dataset.open; } });
  app.addEventListener("input", (e) => {
    const q = e.target.dataset && e.target.dataset.q;
    if (q === undefined) return;
    const s = sessionsCache.find((x) => String(x.id) === q);
    const v = parseInt(e.target.value, 10);
    draft[q] = Number.isInteger(v) ? Math.min(999, Math.max(s ? s.reserved : 0, v)) : undefined;
    armed = false;
    refreshDirty();
  });
  app.addEventListener("change", guard(async (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.q !== undefined) return; // 已在 input 時就地更新，這裡不重畫（避免吃掉緊接著的按鈕點擊）
    if (t.dataset && t.dataset.member) {
      const value = t.dataset.field === "brand_scope" ? (t.value || null) : t.value;
      if (!confirm("確定要修改這位成員的權限？")) { await vPerm(); return; }
      await api("PATCH", "/api/members/" + t.dataset.member, { [t.dataset.field]: value }); await vPerm(); flash("已更新");
    }
  }));
  app.addEventListener("submit", guard(async (e) => {
    const f = e.target;
    const kind = f.dataset.form;
    if (!kind) return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f).entries());
    if (kind === "note") { await api("POST", `/api/orders/${f.dataset.id}/note`, { text: v.text }); await vOrder(f.dataset.id); }
    else if (kind === "newslot") {
      await api("POST", "/api/sessions", { ...v, capacity: Number(v.capacity), end_date: v.end_date || null, start_time: v.start_time || null });
      await vSlots(); flash("已新增梯次");
    } else if (kind === "newmember") {
      await api("POST", "/api/members", { ...v, brand_scope: v.brand_scope || null }); await vPerm(); flash("已加入成員");
    }
  }));
  document.addEventListener("submit", guard(async (e) => {
    const f = e.target;
    if (f.dataset.form !== "status") return;
    e.preventDefault();
    const dlg = f.closest("dialog");
    const v = Object.fromEntries(new FormData(f).entries());
    const id = dlg.dataset.id;
    await api("POST", `/api/orders/${id}/status`, { status: dlg.dataset.to, note: v.note || "", bank_last5: v.bank_last5 || "", payment_method: v.payment_method || "" });
    dlg.close();
    await vOrder(id); flash("已更新訂單狀態");
  }));
  window.addEventListener("hashchange", route);

  async function boot() {
    if (!location.hash) history.replaceState(null, "", "#/dash");
    await route();
  }
  (async () => {
    try { cfg = await (await fetch("/api/config")).json(); } catch { /* 用預設 */ }
    try { const r = await api("GET", "/api/me"); me = r.member; await boot(); }
    catch (e) { if (!e.silent) await renderLogin(); }
  })();
})();
