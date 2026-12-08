# 龍洞館 課程頁（/longdong/courses/）電腦版設定；ld_pages.py 會自動併進 LD_PAGES["ld_courses"]。
# 元素座標：docs/longdong/courses-canva-elements.json（scripts/longdong/courses_elements.py）。
# 價格照 Canva 寫的（龍洞館價格不在 prices.json，不用 priceId）。


def page():
    from ld_pages import head_footer, LD, LINE, LD_LEGAL_LINKS
    pairs, ov = head_footer("LB4SQj4X75G9bWTc", ("LBVZ4PrWHpFcRjDr", "LBGf6bj4B3vMMKVd"), ("LBxLZTB5NPSbv6Wz", "LBQt20rgm2670t6p"),
                            {"book": ("LBF8T9QsNGmTMlTV", "LBr6dWc7BJY1KZ97"), "contact": ("LBHgJW3TGgB2cX65", "LB91g58TgHvWcRw7"),
                             "legal": "LBR0SVpKRG7RDq9k", "social": ("LBCbWRdqV2zcq1ml", "LINE 尚未開通")})
    W, Y, LB = "#ffffff", "#edc40f", "#bfe3ee"
    ov.update({
        # 12/08 Ambre：船潛寫法同綠島館（1 趟＝2 支；預訂頁本來就這樣寫）
        "LByVKHPrSlyJMX2x": {"text": "已有證照，岸潛和船潛都能約。\n岸潛 1 支\n1 對 1 NT$1,950／人\n1 對 2 NT$1,450／人\n1 對 3 NT$1,250／人\n1 對 4（含以上）NT$1,150／人\n\n船潛 1 趟（2 支）\n1 對 1 NT$4,900／人\n1 對 2 NT$3,900／人\n1 對 3 NT$3,500／人\n1 對 4（含以上）NT$3,300／人"},
        # OW＋AOW 卡：字縮 0.9 後網頁在「電｜腦錶」斷行（Canva 在「裝｜備」斷）→ 手動在「裝備」後換行
        "LBB4hrrzvgfwls16": {"text": "10 支潛水、線上學科、所有輕重裝備\n和電腦錶。\n適合想一次考完兩張證照的你。"},
        # 進修課程：Canva「近一步」是錯字 → 「進一步」（綠島館同一處已改）
        "LB7r24kvJmhl6gZ5": {"text": "複習 Re-active　NT$5,000／人\n高氧 EAN　NT$5,000／人\n緊急反應 EFR　NT$4,500／人\n"
                                     "救援 Rescue　NT$8,000／人\n潛水長 DM　NT$38,000／人\n\n\n進階課程請私訊我們獲取進一步資訊"},
        # 下水前請先看：多色文字（黃色健康問卷）→ autoLinks 不處理 spans，〈退款與改期政策〉在這裡做成連結
        "LBT2FyWs0X1KLS0R": {"spans": [
            {"t": "・有心臟病、高血壓、糖尿病、癲癇、氣喘、肺部疾病、耳鼻喉問題、\n    近期動過手術或懷孕，不建議潛水，或需先經醫師評估。\n ", "c": W},
            {"t": "   報名時會請你填 PADI 健康問卷。", "c": Y},
            {"t": "\n・潛水後至少間隔 12–18 小時再搭飛機。\n・潛水前 8–12 小時不喝酒；前一晚睡飽，感冒鼻塞請改期。\n・天候或海況不佳時，教練會以安全為優先調整或取消，\n    退款方式請見", "c": W},
            {"t": "〈退款與改期政策〉", "c": W, "href": LD + "/refund/", "ul": True}]},
    })
    BK = LD + "/booking/?item="
    return {
        "canva": "longdong/courses-canva-elements.json",
        "title": "課程｜龍洞館",
        "active": LD + "/courses/",
        "homeUrl": LD + "/",
        "css": "/assets/css/longdong.css",
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場", 0, 1500),
            ("ow", "PADI OW 初級", 1500, 2580),
            ("aow", "AOW 進階", 2580, 3700),
            ("plans", "其他方案", 3700, 4560),
            ("before", "下水前請先看", 4560, 5110),  # 從 4560 開始：手機上神仙魚和綠色洞壁整塊放在這段開頭
            ("footer", "頁尾", 5110, 6000),
        ],
        "anchors": {"plans": 3742},  # 關於頁「Fun Dive」連 /longdong/courses/#plans（「其他方案」標題上方 40px）
        "pairs": pairs + [
            ("LBxLZTB5NPSbv6Wz", "LBYHsfxq8bCMshfZ", "/"),  # 館別切換鈕
            ("LBW9DByfgLdJbDbC", "LBnkhhHTbMQqzLln", BK + "ow"),
            ("LByPtgxF7KZ4NhBn", "LB0nHPskQW1kXtSN", BK + "aow"),
            ("LBwzRl8blK0pfpBB", "LBDSkc1Mm5qzXFJd", BK + "ow-aow"),
        ],
        # 開場照片下半段（標題、說明文字到 OW 段之間）一大片空白 → 放綠島館首頁那種「向下捲動」（12/07 Ambre）：
        #   字照綠島館首頁（18px 粗體白字、字距 0.13、置中），下面一條白色細線（longdong.css .hc-dscroll），放在海扇左邊的深藍空白正中間
        "extraItems": [{"kind": "text", "id": "LDcScrollHint", "x": 334.2, "y": 1120, "w": 111.7, "fs": 18.0, "fw": 700, "color": "#ffffff",
                        "lh": 1.4, "align": "center", "ls": 0.13, "text": "向下捲動", "cls": "hc-dscroll"}],
        "autoLinks": LD_LEGAL_LINKS,
        "overrides": ov,
    }
