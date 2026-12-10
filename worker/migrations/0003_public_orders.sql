-- S4：公開下單（網站預訂頁 → Worker）。已套用到雲端的 0001、0002 不動，新改動寫在這裡。

-- 客人填的保險與名單資料（生日、緊急聯絡人、其他參加者），JSON 文字；只有有「看訂單」權限的後台成員看得到。
ALTER TABLE orders ADD COLUMN details TEXT;

-- 濫用限制：同一個來源（IP 的雜湊，不存原始 IP）每個時間窗最多幾次下單請求。
-- bucket＝時間窗編號（unix 秒 ÷ 600）；hits＝這個窗內的次數。
CREATE TABLE rate_limits (
  key    TEXT    PRIMARY KEY,
  bucket INTEGER NOT NULL,
  hits   INTEGER NOT NULL
);

-- 佔名額的「保險絲」：下單的 D1 batch 裡，每個 UPDATE sessions 後面接一句
--   INSERT INTO reserve_guard (ok) SELECT CASE WHEN changes() = 1 THEN 1 END
-- 名額不夠或梯次關閉時 UPDATE 不會動到任何一列，這句就會違反 NOT NULL 而失敗，整個 batch 回滾（訂單、編號、其他梯次的佔位都不留）。
-- 成功的批次最後會 DELETE FROM reserve_guard 清空，所以表平常是空的。
CREATE TABLE reserve_guard (
  ok INTEGER NOT NULL CHECK (ok = 1)
);
