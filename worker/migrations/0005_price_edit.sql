-- 後台改價格（Ambre 12/11 決定：草稿 → 試算檢查通過 → 發布；發布後由 GitHub Actions 同步進網站的 prices.json）。已套用的 0001–0004 不動。
-- price_draft：目前的草稿（只有一份，id 固定 1），data＝只含「有改的項目」的 JSON：{ "項目id": { price, single 或 tiers } }。
--   checked_hash：最近一次「試算檢查」通過時，草稿內容（data）的雜湊；草稿一改就清成 NULL，發布時必須相符。
CREATE TABLE price_draft (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  data         TEXT    NOT NULL,
  updated_by   TEXT    NOT NULL,
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  checked_hash TEXT
);
-- price_versions：每次發布一筆。data＝發布當下「全部項目」的價格（完整值，不是只有改的），changes＝這次改了什麼（給人看）。
--   最新一筆就是「目前要上線的價格」；GitHub Actions 每隔一陣子從 /api/public/prices-published 取最新一筆寫進 prices.json。
CREATE TABLE price_versions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  data         TEXT    NOT NULL,
  changes      TEXT    NOT NULL,
  note         TEXT,
  published_by TEXT    NOT NULL,
  published_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
