// 共用的回應與錯誤處理。
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export async function readJson(request, maxBytes = 64 * 1024) {
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "too_large", "資料太大");
  try {
    const v = JSON.parse(text || "{}");
    if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("not object");
    return v;
  } catch {
    throw new HttpError(400, "bad_json", "資料格式不正確");
  }
}

// 台灣時間（UTC+8）：KPI 的「本月」「本週」用台灣日曆算。
const TZ_MS = 8 * 3600 * 1000;
export function taipei(now = Date.now()) {
  const d = new Date(now + TZ_MS);
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const monthStartLocal = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const monthStartUtcIso = new Date(monthStartLocal - TZ_MS).toISOString().replace(/\.\d+Z$/, "Z");
  const dow = (d.getUTCDay() + 6) % 7; // 週一＝0
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow));
  const sun = new Date(mon.getTime() + 6 * 86400000);
  const f = (x) => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
  return { ymd, ymdCompact: ymd.replaceAll("-", ""), monthStartUtcIso, weekStart: f(mon), weekEnd: f(sun) };
}
