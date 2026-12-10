// 寄信：Mailer 介面＋預設實作。
// 介面：mailer.send({ to, subject, text }) → { sent: boolean, note?: string }。失敗丟錯。
// 預設實作（沒有設定寄信服務時）：不寄，只把「本來要寄的信」記錄在 order_events（kind=email），後台訂單明細看得到。
// 寄信服務：Ambre 12/10 選了 Resend。要同時有 RESEND_API_KEY（Worker secret，由 Ambre 自己貼進 Cloudflare）
// 和 MAIL_FROM（寄件人，必須是在 Resend 驗證過的網域，例如「The Reef <noreply@你的網域>」）才會真的寄；少一個就維持不寄、只記錄。
import { OWNER_DEFAULT, renderMail } from "./mail-templates.js";

export const noopMailer = {
  name: "none",
  async send() { return { sent: false, note: "尚未設定寄信服務，沒有寄出" }; },
};

// Resend：POST https://api.resend.com/emails（Authorization: Bearer <key>）。失敗丟錯，由 sendOrderMail 記錄、不影響訂單。
export function resendMailer(env, fetchImpl = fetch) {
  return {
    name: "resend",
    async send({ to, subject, text }) {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [to],
          subject,
          text,
          reply_to: env.NOTIFY_EMAIL || OWNER_DEFAULT,
        }),
      });
      if (!res.ok) {
        let detail = "";
        try { detail = String((await res.json()).message || "").slice(0, 100); } catch { /* 回應不是 JSON 就算了 */ }
        throw new Error(`Resend ${res.status}${detail ? " " + detail : ""}`);
      }
      return { sent: true };
    },
  };
}

export function getMailer(env) {
  if (env.__mailer) return env.__mailer; // __mailer：測試時注入假的寄信器
  if (env.RESEND_API_KEY && env.MAIL_FROM) return resendMailer(env);
  return noopMailer;
}

// 寄一封訂單相關的信；結果一律記錄到 order_events，絕不丟錯（寄信失敗不能影響訂單或付款回寫）
export async function sendOrderMail(env, orderId, kind) {
  try {
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?1").bind(orderId).first();
    if (!order) return;
    const items = (await env.DB.prepare("SELECT item_name, quantity, line_total FROM order_items WHERE order_id = ?1 ORDER BY id").bind(orderId).all()).results;
    const mail = renderMail(kind, order, items, env);
    const label = kind === "paid" ? "付款成功確認信（客人）" : "新訂單通知（店家）";
    let text;
    try {
      const r = await getMailer(env).send(mail);
      text = r.sent ? `${label}已寄出：${mail.to}` : `${label}沒有寄出（${r.note || "未寄出"}）：主旨「${mail.subject}」，收件人 ${mail.to}`;
    } catch (e) {
      text = `${label}寄送失敗：${String(e && e.message || e).slice(0, 120)}`;
    }
    await env.DB.prepare("INSERT INTO order_events (order_id, actor, kind, text) VALUES (?1, 'system', 'email', ?2)").bind(orderId, text).run();
  } catch (e) {
    console.error("sendOrderMail", e && e.stack ? e.stack : e);
  }
}
