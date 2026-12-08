# 龍洞館（/longdong/…）各頁設定，格式同 scripts/canvas_pages.py；canvas_pages.py 最後會併進 PAGES。
# 跟綠島館不同：頁首、頁尾不從首頁拿（shared），每頁用 Canva 自己那一頁的元素（手機版 ld_mobile.json 的 self: true）。
LD = "/longdong"
LD_LEGAL_LINKS = {"〈服務條款〉": LD + "/terms/", "〈隱私權政策〉": LD + "/privacy/", "〈退款與改期政策〉": LD + "/refund/", "〈退款與停航政策〉": LD + "/refund/"}
LINE = "https://line.me/R/ti/p/@011adpiv"
MAIL = "mailto:thereef.divingresort@gmail.com"
IG = "https://www.instagram.com/pioneerdiver/"
MAP = "https://www.google.com/maps/search/?api=1&query=%E6%96%B0%E5%8C%97%E5%B8%82%E8%B2%A2%E5%AF%AE%E5%8D%80%E5%92%8C%E7%BE%8E%E6%9D%91%E9%BE%8D%E6%B4%9E%E8%A1%9762-7%E8%99%9F"


def toc_spans(lines, color):
    out = []
    for i, t in enumerate(lines):
        out.append({"t": t, "c": color, "href": f"#t{i + 1}"})
        if i < len(lines) - 1:
            out.append({"t": "\n", "c": color})
    return out


def head_footer(nav, book, sw, foot):
    """頁首（選單、預訂鈕、館別切換鈕）、頁尾（預訂課程、聯絡我們、條款連結、社群）共用設定。
    nav＝選單文字 id；book＝(形狀, 文字)；sw＝(切換鈕形狀, 綠島館文字)；foot＝dict(book, contact, legal, social)"""
    pairs = [(book[0], book[1], LD + "/booking/"), (foot["book"][0], foot["book"][1], LD + "/booking/"),
             (foot["contact"][0], foot["contact"][1], LD + "/about/#contact")]
    ov = {
        # 「中｜EN」：龍洞館還沒有英文版，先不連；「綠島館 ⇄ 龍洞館」只在手機選單出現（data-m）
        nav: {"links": [["課程", LD + "/courses/"], ["　", None], ["關於", LD + "/about/"], ["　", None], ["中｜", None], ["EN", None],
                        ["綠島館 ⇄ 龍洞館", "/", "switch"]]},
        sw[1]: {"spans": [{"t": "綠島館", "c": "#8fa3b8", "href": "/"}]},
    }
    # 頁尾條款連結、社群、公司資訊、按鈕大小位置：照綠島館頁尾（見下面 FOOTER_GI／footer_relayout，檔案最後併進每頁）
    return pairs, ov


# ===== 頁尾：照綠島館頁尾（12/07 Ambre：兩顆按鈕大小不一樣、資訊不對 → 版型、內容都跟綠島館一樣）=====
# 綠島館頁尾元素位置（src/_data/home.json footer 段，段內座標）；龍洞館每頁的頁尾整組照這個排，
#   上下位置跟著該頁「準備好下水了嗎？」（Canva 上每頁頁尾高度不同，分隔線在底圖、跟標題的距離每頁都一樣）
# 跟綠島館不同的只有：品牌「The Reef 綠芙｜龍洞館」（照 Canva）、地址、條款連結（/longdong/…）、Instagram（@pioneerdiver）
LD_CO = {"address": "新北市貢寮區和美村龍洞街 62-7 號", "instagramUrl": IG,
         "legalLinks": [{"label": "服務條款", "href": LD + "/terms/"}, {"label": "隱私權政策", "href": LD + "/privacy/"},
                        {"label": "退款與改期政策", "href": LD + "/refund/"}]}
# 頁尾兩顆按鈕：平常＝深底淺框（原「聯絡我們」），滑過／鍵盤選到＝橘底白字（原「預訂課程」），樣式在 canvas-page.css .hc-fbtn
FBTN = {"w": 210, "h": 56, "radius": 28, "fs": 16, "bg": "#0a1c2e", "color": "#efe8da", "bw": 2, "bc": "#efe8da", "cls": "hc-fbtn"}
FOOTER_GI = {
    "heading": {"x": 121.7, "y": 583.2, "fs": 44.3},
    "book": dict(FBTN, x=576.9, y=586.7),
    "contact": dict(FBTN, x=802.9, y=586.7),
    "brand": {"x": 128.1, "y": 719.1, "w": 469.0, "fs": 23.0},
    "company": {"x": 128.1, "y": 774.5, "w": 701.4, "fs": 16.7, "lh": 1.8, "site": "companyLines", "co": LD_CO, "text": ""},
    "legal": {"x": 847.7, "y": 774.5, "w": 259.7, "fs": 16.7, "lh": 1.8, "ul": True, "site": "legalLinks", "co": LD_CO, "text": ""},
    "social": {"x": 1197.4, "y": 807.1, "w": 236.5, "fs": 16.7, "lh": 1.8, "site": "social", "co": LD_CO, "text": ""},
    "copy": {"x": 128.1, "y": 894.2, "w": 469.0, "fs": 12.0},
}
# 每頁頁尾元素 id（同 ld_mobile.py footer() 的順序）
FOOTER_IDS = {
    "ld_terms": ("LB0nYQT1PXyx6ymf", "LBg127SJxV0PWZf0", "LBmm5ywp9lRf3klN", "LBn54ZwSTbn8pXKX", "LBqqrG3hPgpQTJdB", "LBSTZxNSXy0WjP17", "LB7RsNd6PCq7Vlj4", "LBwYp4cjYPR8zLPG"),
    "ld_privacy": ("LBdX1d6BSBTZXP7c", "LBSmC8LSTzL20dbW", "LBjc3fsqrybJdjys", "LBHR7RcngMJ2WJs2", "LBhlbLTgzvdYLmrD", "LB5LmCDDhkhbGzp1", "LByFvSgC7g8wfyPr", "LBFFmH9g4LPQHWkj"),
    "ld_refund": ("LB8Fw5Qn8rSQnHyK", "LBY8nnHS9488mnGr", "LB2k7w5s08XLxMXc", "LB1gGyqcbZxQj0bK", "LBHK5lcMnGPJx04C", "LB78HPZM60sVpp4J", "LB4lmtByZJhCkwSR", "LB1mCddBk4YnCM97"),
    "ld_about": ("LBB8JMZ5KxVtJrHv", "LBzpssyvvCpJnyN2", "LBjxTM7zTKF3ntN4", "LBKTKnp0WVhXG3db", "LB9s65T50khF8VVy", "LBzDDlrgJRvbDV06", "LB8tQ0lCdNCmg4jx", "LBdPc7YsdpJrgLCW"),
    "ld_booking": ("LBB8JMZ5KxVtJrHv", "LBzpssyvvCpJnyN2", "LBjxTM7zTKF3ntN4", "LBKTKnp0WVhXG3db", "LB9s65T50khF8VVy", "LBzDDlrgJRvbDV06", "LB8tQ0lCdNCmg4jx", "LBdPc7YsdpJrgLCW"),
    "ld_home": ("LB4C95M0zrP4DnVf", "LBH0zXfcB7jRtkl1", "LB1QKTqsJyzJZxHz", "LBQtSld2zgVqz6lY", "LBQfgnb8bd239LfV", "LB1cKmQkw3JM7PQc", "LB4Cv7tLfQr50ff8", "LB5TNVT7gTP4Jk72"),
    "ld_courses": ("LB7C3BnPHHPZtdBJ", "LBF8T9QsNGmTMlTV", "LBHgJW3TGgB2cX65", "LBQxRF3sx3fHzvDY", "LBSDGFj4DsFtwGsX", "LBR0SVpKRG7RDq9k", "LBCbWRdqV2zcq1ml", "LBx7FT2CTcfdfk73"),
}


def footer_relayout(ids):
    """build-canvas-data.py 的 relayout：頁尾整組照綠島館排。給綠島館頁尾段內座標，產生器以「準備好下水了嗎？」
    （ids[0]）為基準算上下位移（＝這頁標題 y − 綠島館標題 y），整組一起移；x 照綠島館。"""
    keys = ["heading", "book", "contact", "brand", "company", "legal", "social", "copy"]
    return {"anchor": (ids[0], FOOTER_GI["heading"]["y"]), "items": {i: dict(FOOTER_GI[k]) for k, i in zip(keys, ids)}}


def _terms():
    pairs, ov = head_footer("LB54QJN8NxWyLw3l", ("LB2Y7SQLgJvVzJw8", "LB31NvMB9DPcXM8W"), ("LB7YjyKrMgnzV9qs", "LBPZg1pdw04gsSRP"),
                            {"book": ("LBg127SJxV0PWZf0", "LBBfbMMqBGNcpzzn"), "contact": ("LBmm5ywp9lRf3klN", "LB0G2prv8HmJbxPh"),
                             "legal": "LBSTZxNSXy0WjP17", "social": ("LB7RsNd6PCq7Vlj4", "LINE 尚未開通")})
    ov.update({
        # 第 10 條：圖上「投地」是錯字 → 「投遞」（綠島館 11/19 同一處已改）
        "LB13mn2FYycgDlGd": {"text": "教練可能在活動中拍攝照片或影片，讓你留念。如果要把能認出你的照片用在官網或社群，請在下水前與教練溝通，也可以事先購買明信片寫好至海底信箱投遞。"},
        # 12/08 Ambre：條款照綠島館（付款方式加銀行匯款、PayPal；天候條款拿掉船班；管轄法院維持新北；不寫綠島免稅那句）
        "LBGYxwkF8X3wMbLt": {"text": "送出預訂並完成付款（PAYUNi 統一金流、銀行匯款或 PayPal）後，我們會寄確認信給你，訂單才算成立。\n如果遇到客滿、價格標示錯誤或其他無法提供服務的情況，我們會主動通知你，並全額退款。"},
        "LBWYJmR6RkVtl3Bs": {"text": "網站價格以新台幣計算。付款可用 PAYUNi 統一金流、銀行匯款或 PayPal，可用的方式以付款頁為準；PayPal 扣除的手續費差額，請到現場以現金補齊。\n課程內容、加購項目和額外費用，以預訂時頁面顯示的內容為準。"},
        "LBxcnWSKXhj3SFFx": {"text": "龍洞的海上活動受天候影響。颱風、東北季風或主管機關公告，都可能讓行程改期或取消，處理方式請看〈退款與改期政策〉。"},
        "LBVR2JT85dcHX4kK": {"lh": 1.9 / 0.9, "spans": toc_spans(["1 適用範圍", "2 經營者資訊", "3 預訂與訂單成立", "4 價格與付款", "5 參加資格與健康", "6 安全規定",
                                                               "7 天候與海況", "8 裝備使用", "9 保險與責任", "10 照片與影像", "11 條款修改", "12 準據法與管轄"], "#12355b")},
        "LBb3TcrXr808D885": {"spans": [{"t": "＋LINE", "c": "#ec6c0c", "href": LINE, "newTab": True}]},  # 12/07 Ambre：統一成可以點
        "LBbRc3nbmyzN3qdg": {"spans": [{"t": "隱私權政策 →", "c": "#ec6c0c", "href": LD + "/privacy/"}, {"t": "\n", "c": "#ec6c0c"},
                                       {"t": "退款與改期政策 →", "c": "#ec6c0c", "href": LD + "/refund/"}]},
        "LBTLprZQH2wmkp9y": {"spans": [{"t": "對條款有疑問，請", "c": "#12355b"}, {"t": "＋LINE", "c": "#ec6c0c", "fw": 700, "href": LINE, "newTab": True},
                                       {"t": "，或寄信到 ", "c": "#12355b"}, {"t": "thereef.divingresort@gmail.com", "c": "#12355b", "href": MAIL}]},
        "LBLDK4RLwGxvxN6m": {"spans": [{"t": "潛伴有限公司（以下稱「綠芙」）\n統一編號：83201186\n地址：新北市貢寮區和美村龍洞街 62-7 號\n電話：", "c": "#ffffff"},
                                       {"t": "0936-871-525", "c": "#ffffff", "href": "tel:+886936871525"}, {"t": "　信箱：", "c": "#ffffff"},
                                       {"t": "thereef.divingresort@gmail.com", "c": "#ffffff", "href": MAIL}]},
    })
    return {
        "canva": "longdong/terms-canva-elements.json",
        "title": "服務條款｜龍洞館",
        "active": None,
        "homeUrl": LD + "/",
        "css": "/assets/css/longdong.css",
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場", 0, 580),
            ("c1", "第 1–4 條", 580, 1320),
            ("c2", "第 5–9 條", 1320, 2140),
            ("c3", "第 10–12 條", 2140, 2610),
            ("closing", "還有其他問題？", 2610, 2830),
            ("footer", "頁尾", 2830, 4000),
        ],
        "anchors": {f"t{i + 1}": round(y - 40) for i, y in enumerate([609.4, 768.1, 993.2, 1151.8, 1343.7, 1535.6, 1694.3, 1852.7, 1978.2, 2170.0, 2328.7, 2454.2])},
        "pairs": pairs + [("LB7YjyKrMgnzV9qs", "LBhSjyY6nFWNQhPF", "/")],
        "autoLinks": LD_LEGAL_LINKS,
        "autoLinksUnderline": ["〈退款與改期政策〉"],
        "sticky": [{
            "id": "toc", "label": "本頁目錄", "box": "LBDwYngjY4R2JMVZ", "lines": ["LBVSDs9Fphbsn3Tl"],
            "imgs": [{"id": "LBD3ttq06DXrKCCm", "file": "terms_coral", "alt": "", "box": [1229, 346, 171, 170]}],
            "members": ["LBTGk3XqWsjp8hdx", "LBVR2JT85dcHX4kK", "LBb3TcrXr808D885"],
            "until": 2600, "top": 16,
        }],
        "overrides": ov,
    }


def _privacy():
    pairs, ov = head_footer("LBtcJt7JkHc5jHL9", ("LBBpSwCRbx5fy8r2", "LBNJS4SJxTf3q9l5"), ("LBgqQ2DRSdjZ3HhH", "LBsX0lk088yjJ03f"),
                            {"book": ("LBSmC8LSTzL20dbW", "LBWSNTthPSm4K49h"), "contact": ("LBjc3fsqrybJdjys", "LB8vPKQGBbTzZ2Dp"),
                             "legal": "LB5LmCDDhkhbGzp1", "social": ("LByFvSgC7g8wfyPr", "LINE 尚未開通")})
    N = "#12355b"
    ov.update({
        "LB5TNH63Slqs5pZS": {"lh": 1.9 / 0.9, "spans": toc_spans(["1 適用範圍", "2 我們蒐集的資料", "3 使用目的", "4 利用期間與對象", "5 你的權利",
                                                               "6 不提供的影響", "7 Cookie", "8 資料安全", "9 政策修改", "10 聯絡窗口"], N)},
        "LB18MXWy1VlFYYpx": {"spans": [{"t": "＋LINE", "c": "#ec6c0c", "href": LINE, "newTab": True}]},  # 12/07 Ambre：統一成可以點
        "LBh3vhntpkWzhGc5": {"spans": [{"t": "服務條款 →", "c": "#ec6c0c", "href": LD + "/terms/"}, {"t": "\n", "c": "#ec6c0c"},
                                       {"t": "退款與改期政策 →", "c": "#ec6c0c", "href": LD + "/refund/"}]},
        "LBKc7fhmkL0gfZVq": {"spans": [{"t": "請", "c": N}, {"t": "＋LINE", "c": "#ec6c0c", "fw": 700, "href": LINE, "newTab": True},
                                       {"t": "，或寄信到 ", "c": N}, {"t": "thereef.divingresort@gmail.com", "c": N, "href": MAIL}]},
        "LBqyKqw8MVSN0qgm": {"spans": [{"t": "潛伴有限公司\n電話：", "c": N}, {"t": "0936-871-525", "c": N, "href": "tel:+886936871525"}, {"t": "　信箱：", "c": N},
                                       {"t": "thereef.divingresort@gmail.com", "c": N, "href": MAIL}, {"t": "\n地址：新北市貢寮區和美村龍洞街 62-7 號", "c": N}]},
    })
    return {
        "canva": "longdong/privacy-canva-elements.json",
        "skip": ["LB8bPPbCPvdzv9Nm"],  # 「龍洞館政策草案」12/07 Ambre：拿掉
        "title": "隱私權政策｜龍洞館",
        "active": None,
        "homeUrl": LD + "/",
        "css": "/assets/css/longdong.css",
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場", 0, 520),
            ("c1", "第 1–3 條", 520, 1210),
            ("c2", "第 4–6 條", 1210, 1880),
            ("c3", "第 7–10 條", 1880, 2640),
            ("closing", "想查詢或刪除你的資料？", 2640, 2840),
            ("footer", "頁尾", 2840, 3800),
        ],
        "anchors": {f"t{i + 1}": round(y - 40) for i, y in enumerate([557.8, 772.5, 1055.8, 1236.2, 1519.5, 1734.2, 1914.5, 2094.9, 2275.2, 2421.2])},
        "pairs": pairs + [("LBgqQ2DRSdjZ3HhH", "LBYvYzqFvDgscC0c", "/")],
        "autoLinks": LD_LEGAL_LINKS,
        "sticky": [{
            "id": "toc", "label": "本頁目錄", "box": "LBk10FdLNGQy5bQr", "lines": ["LBqLjyyGH1tDg3Rc"],
            "imgs": [{"id": "LBkkkB5d05gLtPlC", "file": "privacy_star", "alt": "", "box": [1255, 535, 96, 96]}],
            "members": ["LB8NWbyYsbrtL29s", "LB5TNH63Slqs5pZS", "LB18MXWy1VlFYYpx"],
            "until": 2215, "top": 79,
        }],
        "overrides": ov,
    }


def _refund():
    pairs, ov = head_footer("LBX4myKTGGZRJNxj", ("LBjtYlWTqr7br8mR", "LBNjDjb6QxH2WGW0"), ("LBXBkJgXXfGn9mZh", "LB9fzLxWqfSVqSSJ"),
                            {"book": ("LBY8nnHS9488mnGr", "LB6YR48dv3fckG8j"), "contact": ("LB2k7w5s08XLxMXc", "LB01qNx437jC5ND2"),
                             "legal": "LB78HPZM60sVpp4J", "social": ("LB4lmtByZJhCkwSR", "LINE 尚未開通")})
    N, O = "#12355b", "#ec6c0c"
    ov.update({
        # 退款比例表：字縮 0.9，每一列位置照 Canva（行距不縮）
        "LBxw9hfpWGsfGQw8": {"lh": round(2.2 / 0.9, 4)},
        "LBDfh3ygfx7JCMs7": {"lh": round(2.2 / 0.9, 4)},
        # 12/08 Ambre：退款與改期條件同綠島館（龍洞沒有船班、線上不賣住宿和船票，那幾項不放）
        "LBlRdKtB0Vqb12hT": {"text": "旅客自己取消時，依出發日往前算（參考〈國內個別旅遊定型化契約〉）："},
        "LBN10WVXWWlDK1ll": {"text": "改期：出發前請盡早聯絡我們，依海況和名額安排。\n因身體狀況、健康問卷未通過或未遵守安全規定而無法下水，屬於旅客自身因素，依上表處理。"},
        "LByqNz9kbM7bj9wy": {"spans": [{"t": "・信用卡付款：退回原信用卡，入帳時間依發卡銀行作業。\n・ATM 轉帳、銀行匯款：退到你提供的帳戶。\n・PayPal：退回原 PayPal 帳戶。\n・作業時間：確認退款後七個工作天內處理。\n・申請方式：", "c": N},
                                       {"t": "加入LINE", "c": O, "fw": 700, "href": LINE, "newTab": True}, {"t": "，或寄信到", "c": N},
                                       {"t": "thereef.divingresort@gmail.com", "c": N, "href": MAIL}, {"t": "，告訴我們訂單編號和原因。", "c": N}]},
        "LBjPjspftKmXWcYn": {"spans": [{"t": "服務條款 →", "c": O, "href": LD + "/terms/"}, {"t": "\n", "c": O},
                                       {"t": "隱私權政策 →", "c": O, "href": LD + "/privacy/"}]},
        "LBgZ8xMvCRZ6SdxV": {"spans": [{"t": "對條款有疑問，請", "c": N}, {"t": "＋LINE", "c": O, "fw": 700, "href": LINE, "newTab": True},
                                       {"t": "，或寄信到 ", "c": N}, {"t": "thereef.divingresort@gmail.com", "c": N, "href": MAIL}]},
    })
    return {
        "canva": "longdong/refund-canva-elements.json",
        "skip": ["LB87KDxZklJW2c1Q"],  # 「龍洞館政策草案」12/07 Ambre：拿掉
        "title": "退款與改期政策｜龍洞館",
        "active": None,
        "homeUrl": LD + "/",
        "css": "/assets/css/longdong.css",
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場", 0, 520),
            ("c1", "第 1 條 天候與海況", 520, 790),
            ("c2", "第 2 條 課程與潛水活動", 790, 1350),
            ("c3", "第 3 條 退款方式與時間", 1350, 1920),
            ("closing", "需要改期或退款？", 1920, 2170),
            ("footer", "頁尾", 2170, 3360),
        ],
        "pairs": pairs + [("LBXBkJgXXfGn9mZh", "LBc3gdBF79tgPVRK", "/")],
        # 第 3 條空白處的藍倒吊魚：電腦版也左右來回游（12/07 Ambre）。去背圖 ld_refund_fish.webp（從 ld_refund_fish_m.webp 切出），
        #   底圖上原本那隻塗成底色；游動在 longdong.css（.hc-fish-ld_refund_fish）。
        #   注意：退款頁的去字底圖不在硬碟上，這兩項是直接改產生出來的 ld_refund.json／ld_refund_s_c3.webp；之後重跑會得到一樣的結果
        "extraFish": [{"code": "R1", "file": "ld_refund_fish", "name": "藍倒吊魚", "anim": {"dx": 0, "dy": 0, "dur": 0.8, "delay": 0, "float": 0},
                       "x": 1068, "y": 1663, "w": 250, "h": 156, "rot": 0}],
        "baseFill": [[1060, 1650, 1325, 1830, "#f5f3ef"]],
        "autoLinks": LD_LEGAL_LINKS,
        "overrides": ov,
    }


def _about():
    pairs, ov = head_footer("LB2hHtQBxddkKcfS", ("LBCvnzXrT4p9D6hl", "LBcSRN08ZKpPZHBd"), ("LBjb2LpTnDKkRtns", "LBW9lRVlfBTMfpVL"),
                            {"book": ("LBzpssyvvCpJnyN2", "LBNRB7PV8cNMzFyX"), "contact": ("LBjxTM7zTKF3ntN4", "LBQCFQgk9K7vLwSg"),
                             "legal": "LBzDDlrgJRvbDV06", "social": ("LB8tQ0lCdNCmg4jx", "LINE 尚未開通")})
    N, O = "#12355b", "#ec6c0c"
    ov.update({
        # 三欄連結
        "LB1S56djqfVDVq1s": {"href": "#access"},
        "LBTxQK6n243Bg8b1": {"href": LD + "/courses/"},
        "LBlC8FflrSWSBMMK": {"href": LD + "/courses/#plans"},
        # 「＋LINE」大標：可以點（12/07 Ambre：LINE 全部統一成可以點）
        "LBFFRz9rTRkD8Bnh": {"spans": [{"t": "＋LINE", "c": N, "href": LINE, "newTab": True}]},
        "LBvLYlBjLxcsn20J": {"spans": [{"t": "電話｜", "c": N}, {"t": "0936-871-525", "c": N, "href": "tel:+886936871525"},
                                       {"t": "\n信箱｜", "c": N}, {"t": "thereef.divingresort@gmail.com", "c": N, "href": MAIL},
                                       {"t": "\nLINE 官方帳號｜", "c": N}, {"t": "@011adpiv", "c": N, "href": LINE, "newTab": True},
                                       {"t": "\n客服時間｜9:00–18:00\n綠芙登記地址｜台東縣綠島鄉公館村柴口 172 號之 2", "c": N}]},
        # Google 地圖：龍洞館地址；公車時刻表：在這頁打開公車時刻表視窗（同首頁那個，見下方 popups；不跳到首頁）
        "LB4kmtqNfW9GCtjj": {"spans": [{"t": "在 Google 地圖開啟 →", "c": O, "href": MAP, "newTab": True, "ul": True}, {"t": "　　", "c": O},
                                       {"t": "查看公車時刻表 →", "c": O, "href": "#bus", "ul": True}]},
        "LBmtSX0gzC0MwkJK": {"text": "留言給我們 or KEN"},
        # KEN 條列：最後一行照 Canva 換行（同綠島館）
        "LBsBjfLDLS4xKdG9": {"text": "從小在關島長大\n在菲律賓及澳洲長期教學\n\n中英台語多聲道\n30年以上的潛水教學資歷\n水下兇巴巴只是怕你會危險\n水上不正經基本是他的常態\n想去世界各地的潛點問他沒錯\n他是活字典。"},
        "LB6Dhd125hKlWVjf": {"spans": [{"t": "我已閱讀並同意", "c": N}, {"t": "〈隱私權政策〉", "c": N, "href": LD + "/privacy/", "newTab": True},
                                       {"t": "，同意綠芙用這些資料回覆我。", "c": N}]},
    })
    return {
        "canva": "longdong/about-canva-elements.json",
        "title": "關於與聯絡｜龍洞館",
        "active": LD + "/about/",
        "homeUrl": LD + "/",
        "css": "/assets/css/longdong.css",
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場", 0, 960),
            ("links", "交通／潛水／Fun Dive", 960, 1260),
            ("contact", "聯絡我們", 1260, 1940),
            ("form", "留言表單", 1940, 2880),
            ("footer", "頁尾", 2880, 3900),
        ],
        "anchors": {"contact": 1250, "access": 1590},
        # 插圖（12/07 Ambre 畫箭頭）：男生潛水員從右下方游進來、海龜從左下方游進來（同一張圖切成兩塊），
        #   女生（海豚）從右下方滑入；出現後原地明顯上下漂浮，旁邊泡泡往上冒（longdong.css）
        "illustrations": {
            "LBt1wtYq4mySLyfV": {"code": "K1", "file": "ld_about_turtle", "name": "潛水員",
                                 "anim": {"dx": 150, "dy": 100, "dur": 1.8, "delay": 0, "float": 0, "bob": 4, "amp": 14},
                                 "parts": [{"key": "t", "name": "海龜", "poly": [[0, 160], [210, 160], [212, 284], [226, 290], [232, 305], [240, 318], [250, 322], [280, 324], [289, 331], [290, 558], [0, 558]], "feather": 0,
                                            "anim": {"dx": -150, "dy": 130, "dur": 2.0, "delay": 0.25, "float": 0, "bob": 4.6, "amp": 14}}]},
            "LBDvg8x35fBSFp5J": {"code": "M1", "file": "ld_about_dolphin", "name": "海豚與潛水女孩",
                                 "anim": {"dx": 160, "dy": 160, "dur": 1.9, "delay": 0, "float": 0, "bob": 4.2, "amp": 16}},
        },
        "pairs": pairs + [("LBjb2LpTnDKkRtns", "LBvbPTsJqV6fPzQ3", "/")],
        "form": {
            "id": "contact-form",
            "fields": [
                ("LBsjPPsZsJCgvMC7", "LB7hGsbkKCj9WQbK", "LB7fSDKfrJ0dkMSv", {"tag": "input", "type": "text", "name": "name", "required": True, "autocomplete": "name"}),
                ("LBvc5YCljYkJGnzX", "LB0qp4kQmtQtgV5F", "LBND0dTZvJN0PwS4", {"tag": "input", "type": "tel", "name": "phone", "required": True, "autocomplete": "tel"}),
                ("LBt6jpq6KB7Gt615", "LB0tpXnjCh7vGJGj", "LBTxCp2r0XRhnJGY", {"tag": "input", "type": "email", "name": "email", "required": True, "autocomplete": "email"}),
                # 選項照設計稿提示字（改期／退訂／其他）
                ("LBLq8VGsWc12FKnR", "LBmDSnPv8hfsc3Ht", "LBWW19RLHV2Lv8bx", {"tag": "select", "name": "plan", "required": True, "options": ["改期", "退訂", "其他"]}),
                ("LBlL6hr2lrlRjxbQ", "LBPbf1fdtDxRlMVZ", "LBFZBRb7m67QjmSc", {"tag": "textarea", "name": "message", "required": True}),
            ],
            "check": ("LBsnwcfVqZVXVm63", "LB6Dhd125hKlWVjf", "agree"),
            "submit": ("LB1sRDyM0rrMKr6X", "LBw3JKkCPrrD3KmH"),
            "msg": {"x": 403.4, "w": 830},
        },
        # 公車時刻表視窗：內容、連結沿用首頁（ld_cfg_home.py popups，文字照 home-canva-elements.json）；
        #   電腦版放在「聯絡我們」右邊插圖上（下緣約在「查看公車時刻表 →」那行），手機版同首頁是畫面正中間的卡片
        "popups": [{"id": "bus", "from": "ld_home", "at": [760, 1370]}],
        "scripts": ["/assets/js/canvas-popup.js"],
        "autoLinks": LD_LEGAL_LINKS,
        "overrides": ov,
    }


LD_PAGES = {"ld_terms": _terms(), "ld_privacy": _privacy(), "ld_refund": _refund(), "ld_about": _about()}


# 其他頁各自一個檔（scripts/longdong/ld_cfg_<頁>.py，裡面 def page(): return {...}），有就併進來
import importlib as _il
for _n in ["home", "courses", "booking"]:
    try:
        _m = _il.import_module("ld_cfg_" + _n)
    except ModuleNotFoundError as _e:
        if _e.name != "ld_cfg_" + _n:
            raise
        continue
    LD_PAGES["ld_" + _n] = _m.page()
for _k, _ids in FOOTER_IDS.items():
    LD_PAGES[_k]["relayout"] = footer_relayout(_ids)
