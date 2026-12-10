// 綠芙 後台 Worker — S1 骨架：只有健康檢查。
// 登入／權限（S2）、名額（S3）、訂單（S4）、金流與信件（S5）之後再加，這裡不處理任何訂單或金流資料。

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health" && (request.method === "GET" || request.method === "HEAD")) {
      // 只回報服務與資料庫是否通；不回傳任何資料列內容。
      let db = "missing";
      if (env.DB) {
        try {
          await env.DB.prepare("SELECT 1").first();
          db = "ok";
        } catch (e) {
          db = "error";
        }
      }
      return json({ ok: db === "ok", service: "thereef-api", db, time: new Date().toISOString() }, db === "ok" ? 200 : 503);
    }

    return json({ ok: false, error: "not_found" }, 404);
  },
};
