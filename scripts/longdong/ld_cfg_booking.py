# 龍洞館 預訂第 1 步（/longdong/booking/）頁面設定。
# Canva 第 7 頁沒有頁首頁尾：scripts/longdong/booking_compose.py 把關於頁的頁首、頁尾接上去（預訂頁元素 y＋138、頁尾接在 1898）。
# 產生：python3 scripts/longdong/booking_compose.py /home/claude/canva/about_base.png /home/claude/canva/booking_base.png /home/claude/canva/booking_page_base.png
#       python3 scripts/build-canvas-data.py ld_booking /home/claude/canva/booking_page_base.png
# 互動（選日期、選項目、算金額）＋第 2–4 步（填資料、確認條款、付款；比照綠島館，12/07）在 src/assets/js/ld-booking.js；金流同綠島館還沒開通。


def page():
    from ld_pages import head_footer, LD, LINE, LD_LEGAL_LINKS
    pairs, ov = head_footer("LB2hHtQBxddkKcfS", ("LBCvnzXrT4p9D6hl", "LBcSRN08ZKpPZHBd"), ("LBjb2LpTnDKkRtns", "LBW9lRVlfBTMfpVL"),
                            {"book": ("LBzpssyvvCpJnyN2", "LBNRB7PV8cNMzFyX"), "contact": ("LBjxTM7zTKF3ntN4", "LBQCFQgk9K7vLwSg"),
                             "legal": "LBzDDlrgJRvbDV06", "social": ("LB8tQ0lCdNCmg4jx", "LINE 尚未開通")})
    # 網頁一打開什麼都還沒選：數量 0、小計 0、摘要「—」（Canva 上的 2 人、31,800 是示意）；ld-booking.js 之後即時更新
    zero = "−　0 人　＋"
    ov.update({
        # 「金額為示意。第 2–4 步沿用綠島館。」12/07 Ambre：拿掉（元素留著當「下一步」提示的位置）
        "LBvw57SgcpzM2NhS": {"text": ""},
        "LBt2SPPPS4mbzKfT": {"text": "請選擇出發日期　▾"},
        "LBBYB51YZpJMPTxS": {"text": zero}, "LB10GQN4b16NGFQr": {"text": zero}, "LBPd0vJXdJk5Z3HZ": {"text": zero}, "LBl6rsWJsJPLHC9p": {"text": zero},
        "LBKTYRK6qTyVqqTP": {"text": "−　1 支　＋"},
        "LB9HPFyKBf72MvSr": {"text": "0"}, "LBntGV4KmfbqlnGk": {"text": "0"}, "LBQLCKYMQ2lYdLdH": {"text": "0"}, "LBwGXRy7wNxfGGbZ": {"text": "0"}, "LB760Tj00kWVdY6X": {"text": "0"},
        "LBfllzxYPSrf330h": {"text": "已選 0 項　　　▾"},
        "LBtk6CdsWw0Dr9dr": {"text": "尚未選擇出發日期"},
        "LBWtDVJJmdlJJVPl": {"text": "—\n—\n—\n—\n—"},
        "LBCdgmG8pgQdL0C9": {"text": "NT$ 0"},
        "LB2xWYLxbPY8ppq5": {"text": "合計　NT$ 0"},
    })
    return {
        "canva": "longdong/booking-page-canva-elements.json",
        # 12/08 Ambre：價格同綠島館，4 個「待業主確認」標籤拿掉
        "skip": ["LBylZQn8ypL1JxV5", "LBFR9w3JW0RMmVNn", "LBq5pDYVpMLBFYtS", "LB9XkXR7PWqZv8qP"],
        "title": "線上預訂｜龍洞館",
        "active": None,
        "homeUrl": LD + "/",
        "css": "/assets/css/ld_booking.css",
        "scripts": ["/assets/js/ld-booking.js"],
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場＋出發日期", 0, 498),
            ("form", "選購＋訂單摘要", 498, 1898),
            ("footer", "頁尾", 1898, 2918),
        ],
        # 「下一步：填資料」：沒有 JS 時直接開 LINE；有 JS 時 ld-booking.js 攔下來，進第 2 步（#step-2）
        "pairs": pairs + [("LBjb2LpTnDKkRtns", "LBvbPTsJqV6fPzQ3", "/"),
                          ("LBjsvv9lj01YtXR8", "LBRvwJ6vCW8tzdCl", LINE), ("LBVVHZh5JmbGnrw8", "LBXKGGSFnt0Z9vMm", LINE)],
        # 右側訂單摘要：跟著捲動（同條款頁目錄），停在合計列下緣
        "sticky": [{
            "id": "ld-summary", "label": "訂單摘要", "box": "LBQMqDryrRpf2jW2", "lines": ["LBk0cDXYtbPFp4mJ", "LBdd4D2CTs9f8FTR"],
            "members": ["LBGD0YsJzRggJhPL", "LBtk6CdsWw0Dr9dr", "LBl3k23SLbWbCbcr", "LBWtDVJJmdlJJVPl", "LBGxjZB5V77Wd3M1", "LBCdgmG8pgQdL0C9",
                        "LBVVHZh5JmbGnrw8", "LBvw57SgcpzM2NhS"],
            "until": 1832, "top": 16,
        }],
        "autoLinks": LD_LEGAL_LINKS,
        "overrides": ov,
    }
