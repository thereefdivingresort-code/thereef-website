-- S5：付款。已套用的 0001–0003 不動。
-- pay_token_hash：下單時產生一組隨機「付款憑證」交給客人的瀏覽器（只存它的 SHA-256），之後建立付款單要出示，避免有人只靠訂單編號（可猜）幫別人的訂單建付款單。
-- pay_ref：金流端的交易編號（PAYUNi 的 TradeNo），付款通知回寫時寫入。
ALTER TABLE orders ADD COLUMN pay_token_hash TEXT;
ALTER TABLE orders ADD COLUMN pay_ref TEXT;
