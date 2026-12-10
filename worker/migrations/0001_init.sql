-- 綠芙 後台 D1 資料表 v1（S1 骨架）。只建表，不放任何資料。
-- 金額一律用整數（新台幣元）；時間用 ISO 8601 文字（UTC）。
-- 館別：GI＝綠島館、LD＝龍洞館（2026-12-10 Ambre）。

PRAGMA foreign_keys = ON;

-- 梯次／名額：一列＝一個館別＋項目＋出發日的梯次。
-- capacity 可由後台手動調整（S3）；reserved 是已佔用名額，下單時用
--   UPDATE sessions SET reserved = reserved + :n WHERE id = :id AND reserved + :n <= capacity
-- 一次完成「檢查並佔位」，避免超賣（S3／S4 實作）。
CREATE TABLE sessions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  brand        TEXT    NOT NULL CHECK (brand IN ('GI', 'LD')),
  item_code    TEXT    NOT NULL,                       -- 對應 src/_data/prices.json 的項目 id
  title        TEXT    NOT NULL,
  start_date   TEXT    NOT NULL CHECK (start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  end_date     TEXT             CHECK (end_date IS NULL OR end_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  capacity     INTEGER NOT NULL DEFAULT 0 CHECK (capacity >= 0),
  reserved     INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  is_open      INTEGER NOT NULL DEFAULT 1 CHECK (is_open IN (0, 1)),
  note         TEXT,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE (brand, item_code, start_date)
);
CREATE INDEX idx_sessions_brand_date ON sessions (brand, start_date);

-- 訂單：order_no 以館別開頭＋日期＋流水號，例 GI20261210-0001、LD20261207-0001。
-- status 值是暫定的，S4 做訂單狀態流程時再依 Ambre 的說法調整。
CREATE TABLE orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no        TEXT    NOT NULL UNIQUE,
  brand           TEXT    NOT NULL CHECK (brand IN ('GI', 'LD')),
  status          TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'paid', 'confirmed', 'cancelled', 'refunded')),
  travel_date     TEXT             CHECK (travel_date IS NULL OR travel_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  contact_name    TEXT    NOT NULL,
  contact_email   TEXT    NOT NULL,
  contact_phone   TEXT,
  contact_line_id TEXT,
  lang            TEXT    NOT NULL DEFAULT 'zh' CHECK (lang IN ('zh', 'en')),
  currency        TEXT    NOT NULL DEFAULT 'TWD',
  total_amount    INTEGER NOT NULL CHECK (total_amount >= 0),  -- 伺服器用 pricing.js 重算的總價（S4）
  note            TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  -- 訂單編號開頭必須跟館別一致：GI 開頭只能是綠島館、LD 開頭只能是龍洞館，格式 XX20261210-0001。
  CHECK (
    (brand = 'GI' AND order_no GLOB 'GI[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]')
    OR
    (brand = 'LD' AND order_no GLOB 'LD[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]')
  )
);
CREATE INDEX idx_orders_brand_created ON orders (brand, created_at);
CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_email ON orders (contact_email);

-- 訂單項目：一筆訂單多個項目；session_id 有值代表佔用該梯次名額。
CREATE TABLE order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  session_id  INTEGER          REFERENCES sessions (id) ON DELETE SET NULL,
  item_code   TEXT    NOT NULL,                        -- 對應 prices.json 的項目 id
  item_name   TEXT    NOT NULL,                        -- 下單當下的名稱（之後改價目表不影響舊訂單）
  quantity    INTEGER NOT NULL CHECK (quantity > 0),   -- 計價用數量（人數 × 支數等，依該項目計價方式）
  unit_price  INTEGER NOT NULL CHECK (unit_price >= 0),
  line_total  INTEGER NOT NULL CHECK (line_total >= 0),
  participants INTEGER          CHECK (participants IS NULL OR participants >= 0), -- 佔名額的人數
  detail      TEXT                                     -- 其他選項（JSON 文字），例如支數、趟數
);
CREATE INDEX idx_order_items_order ON order_items (order_id);
CREATE INDEX idx_order_items_session ON order_items (session_id);

-- 角色：權限層級的名稱表。用表而不是 CHECK，S2 要增減角色時不必重建 members。
-- 這三個角色是 S1 的暫定值，S2 做權限設定頁前要跟 Ambre 確認名稱與權限範圍。
CREATE TABLE roles (
  code        TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  description TEXT
);
INSERT INTO roles (code, label, description) VALUES
  ('owner',   '擁有者', '全部功能，含權限設定'),
  ('manager', '管理者', '訂單、名額、價格；不含權限設定'),
  ('viewer',  '檢視者', '只能看，不能改');

-- 後台成員：用 Google 帳號 email 登入（S2），email 一律小寫存放以便比對白名單。
-- 這裡不預放任何成員；第一位 owner 要由 S2 的流程建立。
CREATE TABLE admin_members (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name  TEXT,
  role          TEXT    NOT NULL REFERENCES roles (code),
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  last_login_at TEXT,
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
