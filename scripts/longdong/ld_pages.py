# 龍洞館（/longdong/…）各頁設定，格式同 scripts/canvas_pages.py；canvas_pages.py 最後會併進 PAGES。
# 跟綠島館不同：頁首、頁尾不從首頁拿（shared），每頁用 Canva 自己那一頁的元素（手機版 ld_mobile.json 的 self: true）。
LD = "/longdong"
LD_LEGAL_LINKS = {"〈服務條款〉": LD + "/terms/", "〈隱私權政策〉": LD + "/privacy/", "〈退款與改期政策〉": LD + "/refund/", "〈退款與停航政策〉": LD + "/refund/"}
LINE = "https://line.me/R/ti/p/@011adpiv"
MAIL = "mailto:thereef.divingresort@gmail.com"
IG = "https://www.instagram.com/pioneerdiver/"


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
    C = "#efe8da"
    pairs = [(book[0], book[1], LD + "/booking/"), (foot["book"][0], foot["book"][1], LD + "/booking/"),
             (foot["contact"][0], foot["contact"][1], LD + "/about/#contact")]
    ov = {
        # 「中｜EN」：龍洞館還沒有英文版，先不連；「綠島館 ⇄ 龍洞館」只在手機選單出現（data-m）
        nav: {"links": [["課程", LD + "/courses/"], ["　", None], ["關於", LD + "/about/"], ["　", None], ["中｜", None], ["EN", None],
                        ["綠島館 ⇄ 龍洞館", "/", "switch"]]},
        sw[1]: {"spans": [{"t": "綠島館", "c": "#8fa3b8", "href": "/"}]},
        foot["legal"]: {"spans": [{"t": "服務條款", "c": C, "href": LD + "/terms/"}, {"t": "\n", "c": C},
                                  {"t": "隱私權政策", "c": C, "href": LD + "/privacy/"}, {"t": "\n", "c": C},
                                  {"t": "退款與改期政策", "c": C, "href": LD + "/refund/"}]},
    }
    if foot.get("social"):  # 12/07 Ambre：LINE 全部統一成可以點（設計稿寫「尚未開通」→ 改「LINE 官方帳號」）
        sid = foot["social"][0] if isinstance(foot["social"], tuple) else foot["social"]
        ov[sid] = {"spans": [{"t": "Instagram", "c": C, "href": IG, "newTab": True}, {"t": "\n", "c": C},
                             {"t": "LINE 官方帳號", "c": C, "href": LINE, "newTab": True}]}
    return pairs, ov


def _terms():
    pairs, ov = head_footer("LB54QJN8NxWyLw3l", ("LB2Y7SQLgJvVzJw8", "LB31NvMB9DPcXM8W"), ("LB7YjyKrMgnzV9qs", "LBPZg1pdw04gsSRP"),
                            {"book": ("LBg127SJxV0PWZf0", "LBBfbMMqBGNcpzzn"), "contact": ("LBmm5ywp9lRf3klN", "LB0G2prv8HmJbxPh"),
                             "legal": "LBSTZxNSXy0WjP17", "social": ("LB7RsNd6PCq7Vlj4", "LINE 尚未開通")})
    ov.update({
        # 第 10 條：圖上「投地」是錯字 → 「投遞」（綠島館 11/19 同一處已改）
        "LB13mn2FYycgDlGd": {"text": "教練可能在活動中拍攝照片或影片，讓你留念。如果要把能認出你的照片用在官網或社群，請在下水前與教練溝通，也可以事先購買明信片寫好至海底信箱投遞。"},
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
        "LByqNz9kbM7bj9wy": {"spans": [{"t": "・信用卡付款：退回原信用卡，入帳時間依發卡銀行作業。\n・ATM 轉帳：退到你提供的帳戶。\n・作業時間：確認退款後七個工作天內處理。\n・申請方式：", "c": N},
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
        "autoLinks": LD_LEGAL_LINKS,
        "overrides": ov,
    }


LD_PAGES = {"ld_terms": _terms(), "ld_privacy": _privacy(), "ld_refund": _refund()}
