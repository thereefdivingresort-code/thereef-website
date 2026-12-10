import prices from "../../../src/_data/prices.json" with { type: "json" };
import { HttpError, json } from "../http.js";
import { can } from "../perms.js";

// 價目表唯一來源是 src/_data/prices.json（對應 Google Sheet 主檔，改價流程不變）；後台這裡只讀。
export async function listPrices({ member }) {
  if (!can(member, "view_orders")) throw new HttpError(403, "forbidden", "沒有這個權限");
  return json({ currency: prices.currency, syncedAt: prices["_同步時間"], groups: prices.groups });
}
