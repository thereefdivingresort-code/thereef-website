// 信件內容模板（純文字）：付款成功確認信（寄客人，繁中／英文）、新訂單通知（寄綠芙信箱，繁中）。
// 只放客人自己填的訂單資訊；不放生日、緊急聯絡人。付款連結、金流資料一律不放。
export const OWNER_DEFAULT = "thereef.divingresort@gmail.com";
const BRAND_ZH = { GI: "綠島館", LD: "龍洞館" };
const BRAND_EN = { GI: "Green Island", LD: "Longdong" };
// 各館的 LINE 官方帳號 ID（找不到館別時用綠島館）
const LINE_ID = { GI: "@011adpiv", LD: "@494ghtbk" };
const lineIdOf = (brand) => LINE_ID[brand] || LINE_ID.GI;
const money = (n) => "NT$ " + Number(n).toLocaleString("en-US");

function itemLines(items, lang) {
  return items.map((i) => {
    const q = i.quantity > 1 ? ` × ${i.quantity}` : "";
    return `- ${i.item_name}${q}　${money(i.line_total)}`;
  }).join("\n");
}

// kind：new_order（新訂單通知，寄店家）｜paid（付款成功確認，寄客人）
export function renderMail(kind, order, items, env = {}) {
  if (kind === "new_order") {
    return {
      to: env.NOTIFY_EMAIL || OWNER_DEFAULT,
      subject: `【新訂單】${order.order_no}　${BRAND_ZH[order.brand]}　${order.travel_date}　${money(order.total_amount)}`,
      text: [
        `有一筆新的網站訂單（${BRAND_ZH[order.brand]}），狀態：待付款。`,
        "",
        `訂單編號：${order.order_no}`,
        `出發日期：${order.travel_date}`,
        `人數：${order.pax}`,
        `聯絡人：${order.contact_name}／${order.contact_phone}／${order.contact_email}`,
        order.note ? `備註：${order.note}` : null,
        "",
        "項目：",
        itemLines(items, "zh"),
        `合計：${money(order.total_amount)}`,
        "",
        "到後台的「訂單」頁可以看到完整資料（含生日、緊急聯絡人、其他參加者）。",
      ].filter((x) => x !== null).join("\n"),
    };
  }
  if (kind === "paid") {
    if (order.lang === "en") {
      return {
        to: order.contact_email,
        subject: `Booking confirmed ${order.order_no} – The Reef Diving (${BRAND_EN[order.brand]})`,
        text: [
          `Hi ${order.contact_name},`,
          "",
          "Thank you! We have received your payment and your booking is confirmed.",
          "",
          `Booking number: ${order.order_no}`,
          `Date: ${order.travel_date}`,
          `Location: The Reef Diving – ${BRAND_EN[order.brand]}`,
          "",
          "Items:",
          itemLines(items, "en"),
          `Total paid: ${money(order.total_amount)}`,
          "",
          "Before your trip we will contact you by phone or LINE to confirm the ferry and meeting time.",
          `Need to change something? Send us your booking number on LINE (${lineIdOf(order.brand)}) or reply to this email.`,
          "",
          "The Reef Diving",
        ].join("\n"),
      };
    }
    return {
      to: order.contact_email,
      subject: `【綠芙潛水】預訂成功 ${order.order_no}（${BRAND_ZH[order.brand]}）`,
      text: [
        `${order.contact_name} 你好，`,
        "",
        "已收到你的付款，預訂成功！",
        "",
        `訂單編號：${order.order_no}`,
        `出發日期：${order.travel_date}`,
        `館別：綠芙潛水 ${BRAND_ZH[order.brand]}`,
        "",
        "項目：",
        itemLines(items, "zh"),
        `已付款合計：${money(order.total_amount)}`,
        "",
        "出發前，我們會用電話或 LINE 跟你確認船班和集合時間。",
        `需要改期或有問題，請用 LINE（${lineIdOf(order.brand)}）傳訂單編號給我們，或直接回覆這封信。`,
        "",
        "綠芙潛水",
      ].join("\n"),
    };
  }
  throw new Error("unknown mail kind: " + kind);
}
