INSERT INTO orders (order_no, brand, status, travel_date, contact_name, contact_email, contact_phone, total_amount, pax, source, payment_method) VALUES
 ('GI20261208-0007','GI','pending','2026-12-14','林○安','a@example.com','09xx-xxx-218',30000,2,'IG-PIN','transfer'),
 ('LD20261208-0003','LD','paid','2026-12-15','陳○宇','b@example.com','09xx-xxx-504',7500,3,'LINE','transfer'),
 ('GI20261207-0006','GI','reschedule','2026-12-16','張○婷','c@example.com','09xx-xxx-771',15300,3,'GOOGLE','paypal'),
 ('GI20261206-0005','GI','refund_req','2026-12-17','<img src=x onerror=alert(1)>','d@example.com','09xx-xxx-093',30000,1,'IG-PIN','transfer');
INSERT INTO order_items (order_id, item_code, item_name, quantity, unit_price, line_total, participants) VALUES
 (1,'ow','OW 初級',2,15000,30000,2),(2,'dsd','體驗潛水',3,2500,7500,3),(3,'fun-boat','Fun Dive 船潛',3,3500,10500,3),(4,'ow','OW 初級',1,15000,15000,1);
INSERT INTO order_events (order_id, actor, kind, text) VALUES (1,'system','created','客人送出預訂'),(2,'system','created','客人送出預訂');
