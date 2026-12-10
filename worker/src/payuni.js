// PAYUNi（統一金流）UPP 整合式支付頁：加解密、簽章、建立付款單、驗證付款通知。
// 資料來源（※官方文件 www.payuni.com.tw/docs 被 robots.txt 擋、官方 SDK 原始碼本次讀不到，下列細節來自兩個第三方來源互相核對，尚未用 PAYUNi 沙盒實測）：
//   - 加密：AES-256-GCM，金鑰＝HashKey（32 字元）的 UTF-8 位元組、IV＝HashIV（16 字元）的 UTF-8 位元組；明文是 URL 編碼的 key=value&… 字串；
//     EncryptInfo ＝ hex( UTF-8( base64(密文) + ":::" + base64(GCM tag 16 位元組) ) )。
//   - HashInfo ＝ SHA-256( HashKey + EncryptInfo + HashIV ) 的大寫十六進位。
//   - 正式環境 UPP：POST https://api.payuni.com.tw/api/upp，表單欄位 MerID、Version=1.0、EncryptInfo、HashInfo。
//   來源：https://ithelp.ithome.com.tw/questions/10213724 （Java 範例）、https://github.com/bear3z/payuni-sdk-ts （非官方 TypeScript 版，README）。
// 【尚未確認、上線前必須用沙盒核對】沙盒網址、付款通知欄位名稱（Status／TradeStatus／TradeNo…）、通知要回傳的內容（目前回 "1|OK"）。
// 商店代號與金鑰只從 Worker 環境讀（PAYUNI_MERCHANT_ID、PAYUNI_HASH_KEY、PAYUNI_HASH_IV），沒設定就整個功能不啟用。
const enc = new TextEncoder();
const dec = new TextDecoder();

export const NOTIFY_OK_BODY = "1|OK"; // 未確認：只確定要回 HTTP 200，內容待沙盒核對
export const DEFAULT_API_BASE = "https://api.payuni.com.tw"; // 沙盒網址未確認，測試時用 PAYUNI_API_BASE 覆寫

export function configured(env) {
  return !!(env.PAYUNI_MERCHANT_ID && env.PAYUNI_HASH_KEY && env.PAYUNI_HASH_IV);
}

const toHex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
function fromHex(h) {
  if (typeof h !== "string" || h.length % 2 || /[^0-9a-fA-F]/.test(h)) throw new Error("bad_hex");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function gcmKey(hashKey, usage) {
  const raw = enc.encode(hashKey);
  if (raw.length !== 32) throw new Error("PAYUNI_HASH_KEY 必須是 32 個字元");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [usage]);
}
function ivBytes(hashIv) {
  const iv = enc.encode(hashIv);
  if (iv.length !== 16) throw new Error("PAYUNI_HASH_IV 必須是 16 個字元");
  return iv;
}

// params：物件 → "k=v&k2=v2"（值做 URL 編碼）
export function buildQuery(params) {
  return Object.entries(params).filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&");
}

export async function encryptInfo(params, hashKey, hashIv) {
  const key = await gcmKey(hashKey, "encrypt");
  const out = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: ivBytes(hashIv), tagLength: 128 }, key, enc.encode(buildQuery(params))));
  const cipher = out.slice(0, out.length - 16), tag = out.slice(out.length - 16);
  return toHex(enc.encode(`${b64(cipher)}:::${b64(tag)}`));
}

export async function hashInfo(encryptInfoHex, hashKey, hashIv) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(hashKey + encryptInfoHex + hashIv)));
  return toHex(d).toUpperCase();
}

// 解密；失敗（金鑰不對、被竄改）丟錯。回傳物件（URL 解碼後的字串值）
export async function decryptInfo(encryptInfoHex, hashKey, hashIv) {
  const text = dec.decode(fromHex(encryptInfoHex));
  const [c, t] = text.split(":::");
  if (!c || !t) throw new Error("bad_format");
  const buf = new Uint8Array([...unb64(c), ...unb64(t)]);
  const key = await gcmKey(hashKey, "decrypt");
  const plain = dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ivBytes(hashIv), tagLength: 128 }, key, buf));
  const out = {};
  for (const [k, v] of new URLSearchParams(plain)) out[k] = v;
  return out;
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// 付款單：回傳要 POST 給 PAYUNi 的網址與表單欄位。MerTradeNo 用訂單編號去掉「-」（只留英數字，避免金流端對特殊字元的限制）
export const merTradeNoOf = (orderNo) => orderNo.replace("-", "");
export async function buildUppRequest(env, order, { returnUrl, notifyUrl, now = Date.now() }) {
  if (!configured(env)) throw new Error("not_configured");
  const params = {
    MerID: env.PAYUNI_MERCHANT_ID,
    MerTradeNo: merTradeNoOf(order.order_no),
    TradeAmt: order.total_amount,
    Timestamp: Math.floor(now / 1000),
    ProdDesc: `The Reef ${order.order_no}`,
    UsrMail: order.contact_email,
    ReturnURL: returnUrl,
    NotifyURL: notifyUrl,
  };
  const EncryptInfo = await encryptInfo(params, env.PAYUNI_HASH_KEY, env.PAYUNI_HASH_IV);
  const HashInfo = await hashInfo(EncryptInfo, env.PAYUNI_HASH_KEY, env.PAYUNI_HASH_IV);
  return {
    action: `${(env.PAYUNI_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, "")}/api/upp`,
    fields: { MerID: env.PAYUNI_MERCHANT_ID, Version: "1.0", EncryptInfo, HashInfo },
  };
}

// 驗證付款通知（或客人導回的結果）：先驗 HashInfo，再解密。驗不過丟錯，呼叫端不得更動任何訂單。
export async function verifyNotify(env, form) {
  const { EncryptInfo, HashInfo } = form;
  if (!EncryptInfo || !HashInfo) throw new Error("missing");
  const expect = await hashInfo(EncryptInfo, env.PAYUNI_HASH_KEY, env.PAYUNI_HASH_IV);
  if (!timingSafeEqual(expect, String(HashInfo).toUpperCase())) throw new Error("hash_mismatch");
  return decryptInfo(EncryptInfo, env.PAYUNI_HASH_KEY, env.PAYUNI_HASH_IV);
}
