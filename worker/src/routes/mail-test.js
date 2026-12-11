// 後台「寄測試信」：只有擁有者（manage_members 權限）能用，只寄到店家信箱，不能指定收件人。
// 用途：不用開放下單，就能確認 Resend 金鑰、寄件網域真的寄得出去。不碰訂單、不碰價格。
import { HttpError, json } from "../http.js";
import { can } from "../perms.js";
import { OWNER_DEFAULT } from "../mail-templates.js";
import { getMailer } from "../mailer.js";

export async function sendTestMail({ env, member }) {
  if (!can(member, "manage_members")) throw new HttpError(403, "forbidden", "沒有這個權限");
  const to = env.NOTIFY_EMAIL || OWNER_DEFAULT;

  if (!env.__mailer) {
    const missing = [];
    if (!env.RESEND_API_KEY) missing.push("RESEND_API_KEY");
    if (!env.MAIL_FROM) missing.push("MAIL_FROM");
    if (missing.length) return json({ ok: false, sent: false, to, message: `還不能寄：Cloudflare 缺少 ${missing.join("、")}` });
  }

  const when = new Date().toLocaleString("zh-TW", { hour12: false, timeZone: "Asia/Taipei" });
  const mail = {
    to,
    subject: "【綠芙後台】寄信測試",
    text: [
      "這是一封測試信。",
      "收到這封信，代表綠芙網站的寄信功能（Resend 金鑰與寄件網域）設定正確。",
      "",
      `觸發人：${member.email}`,
      `時間（台北）：${when}`,
      "",
      "這封信不是訂單，不需要回覆。",
    ].join("\n"),
  };

  try {
    const r = await getMailer(env).send(mail);
    if (!r.sent) return json({ ok: false, sent: false, to, message: r.note || "沒有寄出" });
    return json({ ok: true, sent: true, to });
  } catch (e) {
    return json({ ok: false, sent: false, to, message: "寄送失敗：" + String((e && e.message) || e).slice(0, 120) });
  }
}
