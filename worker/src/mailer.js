// 寄信：Mailer 介面＋預設實作。
// 介面：mailer.send({ to, subject, text }) → { sent: boolean, note?: string }。失敗丟錯。
// 預設實作（沒有設定寄信服務時）：不寄，只把「本來要寄的信」記錄在 order_events（kind=email），後台訂單明細看得到。
// 寄信服務還沒選定（Ambre 待決定：Resend 免費版／Gmail API），選定後只需新增一個實作並在 getMailer 依環境變數選用，其他程式不用改。
import { renderMail } from "./mail-templates.js";

export const noopMailer = {
  name: "none",
  async send() { return { sent: false, note: "尚未設定寄信服務，沒有寄出" }; },
};

export function getMailer(env) {
  // 之後：if (env.RESEND_API_KEY) return resendMailer(env); if (env.GMAIL_REFRESH_TOKEN) return gmailMailer(env);
  return env.__mailer || noopMailer; // __mailer：測試時注入假的寄信器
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
