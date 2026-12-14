// 綠芙 後台 Worker：/health、/api/*。後台頁面（admin/）由同一個 Worker 的靜態檔案服務。
// 金流（S5）之後再加；這裡不處理任何付款資料。
import {
  assertSameSiteWrite, currentMember, memberForLogin, sessionCookie, signSession, verifyGoogleIdToken,
} from "./auth.js";
import { expirePending } from "./expire.js";
import { HttpError, json, readJson } from "./http.js";
import { addNote, exportCsv, getOrder, listOrders, setStatus } from "./routes/orders.js";
import { dashboard } from "./routes/dashboard.js";
import { checkDraft, discardDraft, listPrices, publishDraft, publishedPrices, saveDraft } from "./routes/prices.js";
import { createSession, listSessions, saveCapacities, setOpen } from "./routes/sessions.js";
import { addMember, listMembers, updateMember } from "./routes/members.js";
import { ROLE_PERMS } from "./perms.js";
import { availability, corsHeaders } from "./routes/public.js";
import { createOrder } from "./routes/public-orders.js";
import { orderStatus } from "./routes/order-status.js";
import { createPayment, payuniNotify, payuniReturn } from "./routes/payments.js";

// [方法, 路徑樣式, 處理函式]；:id 會放進 params。
const ROUTES = [
  ["GET", "/api/dashboard", dashboard],
  ["GET", "/api/orders", listOrders],
  ["GET", "/api/orders.csv", exportCsv],
  ["GET", "/api/orders/:id", getOrder],
  ["POST", "/api/orders/:id/status", setStatus],
  ["POST", "/api/orders/:id/note", addNote],
  ["GET", "/api/sessions", listSessions],
  ["POST", "/api/sessions", createSession],
  ["PUT", "/api/sessions/capacity", saveCapacities],
  ["POST", "/api/sessions/:id/open", setOpen],
  ["GET", "/api/prices", listPrices],
  ["PUT", "/api/prices/draft", saveDraft],
  ["DELETE", "/api/prices/draft", discardDraft],
  ["POST", "/api/prices/check", checkDraft],
  ["POST", "/api/prices/publish", publishDraft],
  ["GET", "/api/members", listMembers],
  ["POST", "/api/members", addMember],
  ["PATCH", "/api/members/:id", updateMember],
];

function match(method, pathname) {
  for (const [m, pattern, handler] of ROUTES) {
    if (m !== method) continue;
    const a = pattern.split("/");
    const b = pathname.split("/");
    if (a.length !== b.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < a.length; i++) {
      if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
      else if (a[i] !== b[i]) { ok = false; break; }
    }
    if (ok) return { handler, params };
  }
  return null;
}

async function health(env) {
  let db = "missing";
  if (env.DB) {
    try {
      await env.DB.prepare("SELECT 1").first();
      db = "ok";
    } catch {
      db = "error";
    }
  }
  return json({ ok: db === "ok", service: "thereef-api", db, time: new Date().toISOString() }, db === "ok" ? 200 : 503);
}

async function handleApi(request, env, url) {
  const method = request.method === "HEAD" ? "GET" : request.method;
  const { pathname } = url;

  if (pathname === "/api/config" && method === "GET") {
    return json({ googleClientId: env.GOOGLE_CLIENT_ID || "", configured: !!(env.GOOGLE_CLIENT_ID && env.SESSION_SECRET) });
  }
  // 金流伺服器呼叫的端點（不是瀏覽器跨站、沒有 Origin；靠 HashInfo 簽章驗證），放在後台來源檢查之前
  if (method === "POST" && pathname === "/api/payuni/notify") return payuniNotify({ request, env, url });
  if (method === "POST" && pathname === "/api/payuni/return") return payuniReturn({ request, env, url });
  // 公開端點（不需登入；自己處理 CORS／來源檢查），必須放在後台來源檢查之前
  if (pathname.startsWith("/api/public/")) return handlePublic(request, env, url);
  if (method !== "GET") assertSameSiteWrite(request, url);

  if (pathname === "/api/auth/google" && method === "POST") {
    const body = await readJson(request);
    const g = await verifyGoogleIdToken(body.credential, env);
    const m = await memberForLogin(env.DB, g.email, env);
    if (!m) throw new HttpError(403, "not_allowed", "這個 Google 帳號不在後台名單內，請聯絡管理者加入");
    const token = await signSession(m.email, env);
    return json({ ok: true, member: publicMember(m) }, 200, { "set-cookie": sessionCookie(token, url) });
  }
  if (pathname === "/api/auth/logout" && method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": sessionCookie("", url, true) });
  }

  const member = await currentMember(request, env);
  if (!member) throw new HttpError(401, "unauthorized", "請先登入");
  if (pathname === "/api/me" && method === "GET") return json({ member: publicMember(member) });

  const hit = match(method, pathname);
  if (!hit) throw new HttpError(404, "not_found", "找不到");
  return hit.handler({ request, env, url, member, params: hit.params });
}

const PUBLIC_ROUTES = {
  "GET /api/public/availability": availability,
  "GET /api/public/prices-published": publishedPrices,
  "POST /api/public/orders": createOrder,
  "POST /api/public/pay": createPayment,
  "POST /api/public/order-status": orderStatus,
};

async function handlePublic(request, env, url) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request, env, "GET, POST, OPTIONS") });
  }
  const method = request.method === "HEAD" ? "GET" : request.method;
  const handler = PUBLIC_ROUTES[`${method} ${url.pathname}`];
  if (!handler) throw new HttpError(404, "not_found", "找不到");
  return handler({ request, env, url });
}

function publicMember(m) {
  return { email: m.email, name: m.display_name, role: m.role, brandScope: m.brand_scope, perms: ROLE_PERMS[m.role] || [] };
}

export default {
  // Cron Trigger（wrangler.jsonc triggers.crons）：每小時掃一次待付款逾期訂單
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(expirePending(env).then((r) => console.log("expirePending", JSON.stringify(r))).catch((e) => console.error("expirePending", e && e.stack ? e.stack : e)));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/health" && (request.method === "GET" || request.method === "HEAD")) return await health(env);
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url);
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return json({ ok: false, error: "not_found" }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ ok: false, error: e.code, message: e.message }, e.status);
      console.error("unhandled", e && e.stack ? e.stack : e);
      return json({ ok: false, error: "server_error", message: "系統發生錯誤" }, 500);
    }
  },
};
