-- S2：對齊 B 定稿後台（2026-12-10）。訂單表還是空的，所以直接重建 orders 以換掉狀態值並加欄位。
-- 狀態（後台標籤）：pending 待付款／paid 已付款／reschedule 改期申請／refund_req 退款申請／refunded 已退款／completed 已完成／cancelled 已取消。
-- 這些狀態值與角色名稱是依 B 定稿提案（角色名稱標示「待定」）整理的暫定值，Ambre 可改。

CREATE TABLE orders_new (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no        TEXT    NOT NULL UNIQUE,
  brand           TEXT    NOT NULL CHECK (brand IN ('GI', 'LD')),
  status          TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'paid', 'reschedule', 'refund_req', 'refunded', 'completed', 'cancelled')),
  travel_date     TEXT             CHECK (travel_date IS NULL OR travel_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  contact_name    TEXT    NOT NULL,
  contact_email   TEXT    NOT NULL,
  contact_phone   TEXT,
  contact_line_id TEXT,
  lang            TEXT    NOT NULL DEFAULT 'zh' CHECK (lang IN ('zh', 'en')),
  currency        TEXT    NOT NULL DEFAULT 'TWD',
  total_amount    INTEGER NOT NULL CHECK (total_amount >= 0),
  pax             INTEGER NOT NULL DEFAULT 0 CHECK (pax >= 0),     -- 參加人數（佔名額）
  source          TEXT,                                            -- 來源編碼，例 IG-PIN、LINE
  payment_method  TEXT             CHECK (payment_method IS NULL OR payment_method IN ('transfer', 'paypal', 'payuni')),
  bank_last5      TEXT,                                            -- 匯款末五碼
  paid_at         TEXT,
  note            TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  -- 訂單編號：館別兩字母＋8 位日期＋「-」＋4 位流水號，例 GI20261210-0001。
  -- D1 的 GLOB 樣式最長 50 位元組，所以拆成短樣式分段檢查。
  CHECK (
    length(order_no) = 15
    AND substr(order_no, 1, 2) = brand
    AND substr(order_no, 3, 8) NOT GLOB '*[^0-9]*'
    AND substr(order_no, 11, 1) = '-'
    AND substr(order_no, 12, 4) NOT GLOB '*[^0-9]*'
  )
);
INSERT INTO orders_new (id, order_no, brand, status, travel_date, contact_name, contact_email, contact_phone,
                        contact_line_id, lang, currency, total_amount, note, created_at, updated_at)
  SELECT id, order_no, brand,
         CASE status WHEN 'confirmed' THEN 'paid' WHEN 'refunded' THEN 'refunded' WHEN 'cancelled' THEN 'cancelled'
                     WHEN 'paid' THEN 'paid' ELSE 'pending' END,
         travel_date, contact_name, contact_email, contact_phone, contact_line_id, lang, currency, total_amount,
         note, created_at, updated_at
  FROM orders;
DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;
CREATE INDEX idx_orders_brand_created ON orders (brand, created_at);
CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_email ON orders (contact_email);
CREATE INDEX idx_orders_travel ON orders (travel_date);

-- 訂單處理紀錄（明細頁右側「紀錄」）
CREATE TABLE order_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actor       TEXT,                                     -- 後台成員 email；系統事件為 system
  kind        TEXT    NOT NULL,                         -- created／status／note／email／payment…
  text        TEXT    NOT NULL
);
CREATE INDEX idx_order_events_order ON order_events (order_id, id);

-- 訂單編號流水號：同館同日從 0001 往上（S4 用「UPDATE … RETURNING」取號）
CREATE TABLE order_counters (
  brand    TEXT    NOT NULL CHECK (brand IN ('GI', 'LD')),
  day      TEXT    NOT NULL CHECK (day GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (brand, day)
);

-- 梯次補「時段」
ALTER TABLE sessions ADD COLUMN start_time TEXT;

-- 角色：照 B 定稿的欄位（擁有者／館長／櫃台）；教練不管，改成「檢視者」。名稱待 Ambre 確認。
UPDATE roles SET label = '館長', description = '訂單、收款、價格、名額、報表；不含成員管理' WHERE code = 'manager';
UPDATE roles SET label = '檢視者', description = '只能看訂單，不能改' WHERE code = 'viewer';
INSERT INTO roles (code, label, description) VALUES ('counter', '櫃台', '看訂單、確認收款、改期、退款');

-- 成員可限定只看某一館（NULL＝兩館都可）
ALTER TABLE admin_members ADD COLUMN brand_scope TEXT CHECK (brand_scope IS NULL OR brand_scope IN ('GI', 'LD'));
