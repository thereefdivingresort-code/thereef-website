// 登入：Google ID token 驗證 → 比對後台成員名單（email 白名單）→ 簽章 session cookie。
// Google 登入只需要公開的 Client ID（GOOGLE_CLIENT_ID）；session 簽章金鑰 SESSION_SECRET 是 Worker secret，不在程式碼裡。
import { HttpError } from "./http.js";

const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
export const COOKIE_NAME = "thereef_admin";
const SESSION_SECONDS = 8 * 3600;

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64urlEncode(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export function b64urlDecode(str) {
  const p = str.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(p);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let jwksCache = { url: "", at: 0, keys: null };
async function getJwks(url, fetchImpl) {
  const now = Date.now();
  if (jwksCache.keys && jwksCache.url === url && now - jwksCache.at < 3600_000) return jwksCache.keys;
  const res = await fetchImpl(url);
  if (!res.ok) throw new HttpError(502, "jwks_unavailable", "無法取得 Google 驗證金鑰");
  const body = await res.json();
  jwksCache = { url, at: now, keys: body.keys || [] };
  return jwksCache.keys;
}
export function resetJwksCache() {
  jwksCache = { url: "", at: 0, keys: null };
}

// 驗證 Google 簽發的 ID token（RS256）。成功回傳 { email, name, sub }。
export async function verifyGoogleIdToken(idToken, env, { fetchImpl = fetch, nowMs = Date.now() } = {}) {
  const clientId = env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new HttpError(503, "login_not_configured", "尚未設定 Google 登入");
  const parts = typeof idToken === "string" ? idToken.split(".") : [];
  if (parts.length !== 3) throw new HttpError(401, "bad_token", "登入憑證不正確");
  let header, payload;
  try {
    header = JSON.parse(dec.decode(b64urlDecode(parts[0])));
    payload = JSON.parse(dec.decode(b64urlDecode(parts[1])));
  } catch {
    throw new HttpError(401, "bad_token", "登入憑證不正確");
  }
  if (header.alg !== "RS256" || !header.kid) throw new HttpError(401, "bad_token", "登入憑證不正確");

  const keys = await getJwks(env.GOOGLE_JWKS_URL || GOOGLE_JWKS_URL, fetchImpl);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new HttpError(401, "bad_token", "登入憑證不正確");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlDecode(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!ok) throw new HttpError(401, "bad_token", "登入憑證不正確");

  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!GOOGLE_ISSUERS.includes(payload.iss) || !aud.includes(clientId)) throw new HttpError(401, "bad_token", "登入憑證不正確");
  if (typeof payload.exp !== "number" || payload.exp * 1000 < nowMs) throw new HttpError(401, "expired", "登入已逾時，請重新登入");
  if (typeof payload.nbf === "number" && payload.nbf * 1000 > nowMs + 60_000) throw new HttpError(401, "bad_token", "登入憑證不正確");
  if (payload.email_verified !== true && payload.email_verified !== "true") throw new HttpError(401, "email_unverified", "Google 帳號的 email 尚未驗證");
  if (typeof payload.email !== "string" || !payload.email.includes("@")) throw new HttpError(401, "bad_token", "登入憑證不正確");
  return { email: payload.email.trim().toLowerCase(), name: payload.name || "", sub: payload.sub };
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(email, env, nowMs = Date.now()) {
  if (!env.SESSION_SECRET) throw new HttpError(503, "login_not_configured", "後台尚未完成設定（缺 SESSION_SECRET）");
  const body = b64urlEncode(enc.encode(JSON.stringify({ e: email, x: Math.floor(nowMs / 1000) + SESSION_SECONDS })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), enc.encode(body)));
  return body + "." + b64urlEncode(sig);
}

export async function readSession(token, env, nowMs = Date.now()) {
  if (!token || !env.SESSION_SECRET) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await hmacKey(env.SESSION_SECRET), b64urlDecode(sig), enc.encode(body));
  } catch {
    return null;
  }
  if (!ok) return null;
  try {
    const p = JSON.parse(dec.decode(b64urlDecode(body)));
    if (typeof p.e !== "string" || typeof p.x !== "number" || p.x * 1000 < nowMs) return null;
    return { email: p.e };
  } catch {
    return null;
  }
}

export function cookieValue(request, name) {
  const h = request.headers.get("cookie") || "";
  for (const part of h.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function sessionCookie(token, url, clear = false) {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${COOKIE_NAME}=${clear ? "" : token}; Path=/; HttpOnly; SameSite=Strict${secure}; Max-Age=${clear ? 0 : SESSION_SECONDS}`;
}

const MEMBER_COLS = "id, email, display_name, role, brand_scope, is_active, last_login_at";

export async function findMember(db, email) {
  return db.prepare(`SELECT ${MEMBER_COLS} FROM admin_members WHERE email = ?1`).bind(email).first();
}

// 登入時：email 在名單且啟用才放行。名單完全是空的時，只有 BOOTSTRAP_OWNER_EMAIL 能成為第一位擁有者。
export async function memberForLogin(db, email, env) {
  let m = await findMember(db, email);
  if (!m) {
    const boot = (env.BOOTSTRAP_OWNER_EMAIL || "").trim().toLowerCase();
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM admin_members").first()).n;
    if (n === 0 && boot && boot === email) {
      await db.prepare("INSERT INTO admin_members (email, role) VALUES (?1, 'owner')").bind(email).run();
      m = await findMember(db, email);
    }
  }
  if (!m || !m.is_active) return null;
  await db.prepare("UPDATE admin_members SET last_login_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?1").bind(m.id).run();
  return m;
}

// 每次請求都重新查名單：角色、停用即時生效。
export async function currentMember(request, env) {
  const s = await readSession(cookieValue(request, COOKIE_NAME), env);
  if (!s) return null;
  const m = await findMember(env.DB, s.email);
  return m && m.is_active ? m : null;
}

// 改資料的請求：同源＋自訂標頭（搭配 SameSite=Strict cookie，擋跨站偽造請求）。
export function assertSameSiteWrite(request, url) {
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) throw new HttpError(403, "bad_origin", "來源不允許");
  if (request.headers.get("x-requested-with") !== "thereef-admin") throw new HttpError(403, "bad_origin", "來源不允許");
}
