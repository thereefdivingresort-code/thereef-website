# 龍洞館 首頁（/longdong/，Canva DAHcCqbH_rg 第 1 頁，1440×8000）：ld_pages.py 會自動併進 PAGES（代號 ld_home）
# 產生：python3 scripts/build-canvas-data.py ld_home /home/claude/canva/home_base.png /home/claude/canva/home_illus.png
#   home_base.png＝去掉文字、按鈕、插圖、公車時刻表視窗的底圖；home_illus.png＝只留插圖的透明圖（位置跟 Canva 一樣）


def _spans(eid):
    """照 Canva 每一段的顏色、粗細做 spans（粗體的段加 fw 700）"""
    import json, os
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    d = json.load(open(os.path.join(root, "docs", "longdong", "home-canva-elements.json")))

    def find(es):
        for e in es:
            if e["id"] == eid:
                return e
            x = find(e.get("children") or [])
            if x:
                return x
    out = []
    for g in find(d["design_content"]["pages"][0]["elements"])["textRegions"]:
        sp = {"t": g["characters"], "c": g["formatting"]["color"]}
        if g["formatting"]["fontWeight"] == "bold":
            sp["fw"] = 700
        out.append(sp)
    out[-1]["t"] = out[-1]["t"].rstrip("\n")
    return out


def _sched(spans):
    """公車時刻表（12/07 Ambre）：Canva 文字（全形空白排的時刻）拆成結構（canvas-page.njk 的 it.sched → 路線＋dl 表格）。
    文字、顏色照 Canva：路線兩段（「…上車 →」／「「龍洞灣海洋公園」下車」，手機分兩行）；每列標籤＋時刻，
    rows＝Canva 的每一行（電腦版照這樣換行），note＝括號說明（手機自成一行）。"""
    import re
    out, row = [], None
    for sp in spans:
        t = sp["t"]
        if sp.get("fw") == 700:  # 路線
            t = t.strip("\n")
            k = t.index("→「")
            out.append({"route": [t[:k + 1], t[k + 1:]], "c": sp["c"], "rows": []})
        elif t.endswith("起站發車"):
            row = {"label": t, "lc": sp["c"], "times": []}
            out[-1]["rows"].append(row)
        elif re.search(r"\d\d:\d\d", t) and row is not None and not t.startswith("（"):
            for ln in t.strip("\n").split("\n"):
                ts = re.findall(r"\d\d:\d\d", ln)
                if ts:
                    row["times"].append(ts)
                    row["tc"] = sp["c"]
        elif t.startswith("（"):
            row["note"], row["nc"] = t, sp["c"]
    return out


def page():
    from ld_pages import head_footer, LD, LD_LEGAL_LINKS, MAP
    pairs, ov = head_footer("LB6L33hH43gv4DFq", ("LBfPCS5VBfwyQGJg", "LB9QMFcsjcBSZ9yT"), ("LB7JJpqJ3ysvddwL", "LBhXYvK9q3tjk7PJ"),
                            {"book": ("LBH0zXfcB7jRtkl1", "LBcYyZqJC2m7xtpq"), "contact": ("LB1QKTqsJyzJZxHz", "LBRb9X9bhQWSLs09"),
                             "legal": "LB1cKmQkw3JM7PQc", "social": ("LB4Cv7tLfQr50ff8", "LINE 尚未開通")})
    N, O = "#12355b", "#ec6b0c"
    ov.update({
        # 公車時刻表內文：Canva 是粗體路線＋一般字班次（產生器整段用第一段的粗細，這裡逐段照 Canva）
        #   12/07 Ambre：時刻對齊成表格（sched：手機每行 4 個、換行對齊第一個時刻；路線「「龍洞灣海洋公園」下車」、括號說明手機自成一行）
        "LBXNPLJsc43L75ST": {"fw": 400, "spans": _spans("LBXNPLJsc43L75ST"), "sched": _sched(_spans("LBXNPLJsc43L75ST"))},
        # 連結
        "LB6VdhyY18qZJWWk": {"href": LD + "/courses/"},           # 開場 選擇潛水課程 →
        "LB8CyMjXdCfF19qP": {"href": LD + "/courses/#plans"},     # 30 m 看 Fun Dive 方案 →
        "LBD5StXp8FDM7N9d": {"spans": [{"t": "在 Google 地圖開啟 →", "c": N, "href": MAP, "newTab": True}, {"t": "　　　", "c": N},
                                       {"t": "認識我們 →", "c": N, "href": LD + "/about/"}]},
        # 「查看公車時刻表 →」：打開本頁的公車時刻表視窗（關於頁連 /longdong/#bus 也會打開）
        "LBygdyKXRkLWnQtv": {"spans": [{"t": "地址｜新北市貢寮區和美村龍洞街 62-7 號\n開車｜國道 1 號接台 62 線，瑞濱下，接台 2 線往宜蘭方向\n公車｜台鐵瑞芳站轉 886，或台鐵基隆站轉 791，\n　　　都在「龍洞灣海洋公園」下車　", "c": N},
                                       {"t": "查看公車時刻表\u00a0→", "c": O, "href": "#bus", "ul": True}]},
        # 公車時刻表視窗：即時班次連結（Canva 文字本身帶的網址），開新分頁
        "LBW5fm5Ml8T78BJx": {"spans": [{"t": "查看 886 即時班次 →", "c": O, "href": "https://pda5284.gov.taipei/MQS/routeinfo.jsp?rid=16565", "newTab": True}]},
        "LBk0skK0RklvND93": {"spans": [{"t": "查看 791 即時班次 →", "c": O, "href": "https://ebus.gov.taipei/Route/RouteSchedule?routeid=0400079100", "newTab": True}]},
        # 錯字：「聲變得」→「聲音變得」（其他字照 Canva）
        "LBsGG1pMdKRPdRQk": {"text": "在水下聽不見平常的喧囂；呼吸器、氣泡和海水裡的聲音變得格外明顯，注意力從日常生活轉移到自己的呼吸與眼前的景色，絕對是最好的解憂特效藥。"},
    })
    return {
        "canva": "longdong/home-canva-elements.json",
        # LBym5MXyKMhd52zs「綠芙｜龍洞館」：地圖插畫上已經有同樣的字（底圖裡），這個文字框位置在地圖上緣，放了會重複
        # LBWKWdRbFGd47TtQ「回到頂部」（FAQ 右下）：12/07 Ambre 拿掉（右下角浮動的回到頂部鈕還在）；箭頭在底圖，用 baseErase 補掉
        "skip": ["LBym5MXyKMhd52zs", "LBWKWdRbFGd47TtQ"],
        "title": "龍洞館",
        "active": None,
        "homeUrl": LD + "/",
        "css": "/assets/css/longdong.css",
        "scripts": ["/assets/js/canvas-popup.js"],
        "buttonIds": True,
        "textScale": 0.9,
        "sections": [
            ("open", "開場", 0, 1000),
            ("intro", "只要一小時就能抵達龍洞", 1000, 1460),
            ("try", "體驗潛水", 1460, 1990),
            ("reef12", "12 m", 1990, 2900),
            ("ow", "18 m／OW", 2900, 3830),
            ("aow", "30 m／AOW", 3830, 4700),
            ("creatures", "龍洞生物", 4700, 5300),
            ("faq", "FAQ", 5300, 6000),
            ("location", "我們在哪裡", 6000, 7100),   # 「在 Google 地圖開啟 → 認識我們 →」在 y 7059，跟地址放同一段
            ("footer", "頁尾", 7100, 8000),
        ],
        "pairs": pairs + [
            ("LB7JJpqJ3ysvddwL", "LBslZJv1BBpDRTBg", "/"),                              # 館別切換鈕（⇄）
            ("LBPg3KYnPBRDwWJ9", "LBgV70hMh7W9sdVw", LD + "/booking/"),                  # 開場 預訂課程
            ("LBl2WB1N80GSt4Lf", "LB0V7WwqdRdbTzv9", LD + "/booking/?item=dsd"),         # 體驗潛水 預訂
            ("LBHJbJ6YKh1rrHSw", "LBJwMJ26sSxPsmYp", LD + "/booking/?item=ow"),          # OW 預訂
            ("LBGmhVjFGw9mj1TY", "LBWXlxzYGhVnMhVQ", LD + "/booking/?item=aow"),         # AOW 預訂
        ],
        # FAQ（同綠島館首頁：手風琴、第一題展開）。Canva 只有第一題有答案，其他題照 Canva 不補（顯示「答案待補」）
        "faq": {
            "q": ["LBlyNTmpkMLFZwFH", "LBJKw1StdGH9C1KV", "LBCVxL8C3BMs4R2p", "LBChn34LQH15l92X", "LB3m8JfJRDWJGtXX"],
            "a": {"LBlyNTmpkMLFZwFH": "LBwFkWNkqVLp3hQs"},
            # 第 2–5 題答案：12/07 Ambre「參照 Excel 的綠芙 QA」→ 試算表「潛水品牌 Stage1｜文案資訊」B01_FAQ 的 A11、B3、A10、A12（照原文）
            "texts": {
                "LBJKw1StdGH9C1KV": "可以，一個人來的客人很多免擔心！【龍洞館】FUN DIVE ＆PADI 課程一人就能成行；【綠島館】套裝行程（Fun Dive、浮潛、體驗潛水）則是2 人以上成行，單人報名加價 500–1,000 元（含機車與導潛費）；FUN DIVE 也是一人成行。",
                "LBCVxL8C3BMs4R2p": "龍洞以微距生態聞名，海蛞蝓種類多到國際攝影潛水客會專程來拍，還有各種蝦蟹、章魚和墨魚等小生物。能見度一般約 10 公尺，夏季好天氣可達 20–30 公尺。如果你喜歡拍照、喜歡慢慢找小生物，龍洞會很好玩。",
                "LBChn34LQH15l92X": "PADI 證照全球通用、終身有效。拿到 OW 後，可以在世界各地的潛店租裝備，參加 18 公尺以內的潛水。如果超過半年到一年沒潛水，建議先上複習課程Re-active （5,000 元/半天）再下水。",
                "LB3m8JfJRDWJGtXX": "OW 其實非常夠用，但若你想在國外或是搭船探索更多潛點或是體驗夜間世界的海底魅力，可以接著學 AOW 進階開放水域，練習深潛（30 公尺）、夜潛、導航和中性浮力。【龍洞館＆綠島館】都有 OW＋AOW 一次考完的套裝。",
            },
            "sign": "LBQLdDY36x1qM6Ty",
            "skip": ["LBGqWR9FSDcXQgwm", "LB153ZGHf2Tr495v", "LBcP2zwKVvJK987y", "LBhK68v3bcrVLkWK"],
            "w": 1120, "rowH": 80, "lineH": 8, "lineOp": 0.25,
        },
        # 底圖裡的 FAQ 分隔線（第一題展開的樣子）拿掉，改由網頁畫（展開別題時線才會跟著移動）
        "baseErase": [[166, y - 1, 1291, y + 10] for y in (5554, 5624, 5704, 5784, 5864)] + [[1288, 5896, 1356, 5968]],  # 最後一塊＝回到頂部箭頭
        # 手機開場插圖窗只到海平面（y 921）：底圖上從海平面附近往下的兩條直線（左邊水深線、「向下捲動」下面的短線）在手機上只剩一小截，
        #   手機用修圖版 ld_home_s_open_m.webp 拿掉（ld_mobile_home.py 開場插圖窗 src）；電腦版底圖不變
        "mobileErase": {"open": [[69, 885, 76, 1000], [744, 900, 751, 1000]]},
        # 公車時刻表視窗：照 Canva 位置（地址右邊）彈出；手機上是置中的卡片
        "popups": [{
            "id": "bus", "label": "搭公車到龍洞館", "box": "LBCRVL0YZ6mGcmBb", "close": "LBJmw5PMKb2QFTLg",
            "members": ["LB86n9jNSgkG6y1s", "LBXNPLJsc43L75ST", "LBW5fm5Ml8T78BJx", "LBk0skK0RklvND93", "LBQm6bsq391cC7XD"],
        }],
        # 插圖（設計師動畫說明 B01–B08）：進場方向照說明，「整體上下飄動」＝float
        "illustrations": {
            "LBZ2684Qw3zH1sCt": {"code": "B01", "file": "ld_home_B01_boxfish", "name": "點斑箱魨幼魚",
                                 "anim": {"dx": 80, "dy": 0, "dur": 1.0, "delay": 0, "float": 4.5}},
            "LBcms39fn1gQPNZl": {"code": "B02", "file": "ld_home_B02_damselfish", "name": "藍色雀鯛魚群",
                                 "anim": {"dx": -60, "dy": 0, "dur": 1.6, "delay": 0, "float": 0, "wobble": 8}},
            "LBXHbsvK6Bpb7LDP": {"code": "B03", "file": "ld_home_B03_cuttlefish", "name": "圖氏後烏賊",
                                 "anim": {"dx": -80, "dy": 0, "dur": 1.2, "delay": 0, "float": 5},
                                 # 觸手飄動（12/07 Ambre：黃色註記都要做）：右邊、下面兩束觸手切出來，各自擺動（longdong.css）
                                 # 切線只在觸手根部（離擺動支點近），下面兩束（arm2）先切、右邊三束（arm1）扣掉 arm2
                                 "parts": [{"key": "arm2", "poly": [[183, 240], [196, 227], [255, 218], [303, 210], [309, 240], [318, 262], [345, 276], [372, 284], [372, 345], [180, 345]]},
                                           {"key": "arm1", "poly": [[314, 50], [445, 50], [445, 345], [314, 345]]}]},
            "LB1fhqcqV0Bfc9kT": {"code": "B04", "file": "ld_home_B04_nudibranch", "name": "海蛞蝓",
                                 "anim": {"dx": 60, "dy": 0, "dur": 1.0, "delay": 0.1, "float": 0}},
            "LBdpLzCscW6NNYqH": {"code": "B05", "file": "ld_home_B05_squid", "name": "軟絲",
                                 "anim": {"dx": -60, "dy": 0, "dur": 1.2, "delay": 0, "float": 5},
                                 "parts": [{"key": "arm", "poly": [[0, 80], [110, 80], [122, 105], [130, 135], [135, 160], [200, 263], [0, 263]]}]},
            "LBYTsnDG6GzmStXy": {"code": "B05b", "file": "ld_home_B05b_school", "name": "沿礁藍色小魚群",
                                 "anim": {"dx": 0, "dy": 0, "dur": 1.4, "delay": 0.3, "float": 0, "wobble": 9}},
            "LBrVN4JmPSnVFR8p": {"code": "B06", "file": "ld_home_B06_snappers", "name": "四線笛鯛", "with": ["LB8FNXxT5ZBGc8j6"],
                                 "anim": {"dx": -80, "dy": 0, "dur": 1.0, "delay": 0, "float": 4.5}},
            "LB2jNgVP8PfQJP4M": {"code": "B07", "file": "ld_home_B07_shrimp", "name": "油彩蠟膜蝦",
                                 "anim": {"dx": 60, "dy": 0, "dur": 1.0, "delay": 0, "float": 0},
                                 # 觸角＋腳交錯著移動（像在走路）：觸角一塊、前腳一塊、後腳一塊
                                 # 觸角只切到根部、不碰螯；前腳＝左邊兩隻、後腳＝右邊兩隻（切線在腳跟身體接的地方）
                                 "parts": [{"key": "ant", "poly": [[0, 30], [104, 30], [108, 60], [108, 70], [112, 79], [116, 85], [118, 88], [120, 91], [121, 94], [124, 97], [124, 104], [128, 112], [118, 122], [106, 124], [101, 131], [94, 131], [80, 128], [0, 128]], "feather": 2, "keep": 4},
                                           {"key": "legA", "poly": [[183, 160], [200, 157], [235, 163], [240, 180], [240, 285], [172, 285], [172, 210], [184, 195]]},
                                           {"key": "legB", "poly": [[240, 162], [250, 155], [265, 150], [295, 147], [325, 147], [345, 150], [369, 152], [369, 285], [240, 285]]}]},
            "LBWgRgB22hGmHVyq": {"code": "B08", "file": "ld_home_B08_ghostpipefish", "name": "瑰麗剃刀魚",
                                 "anim": {"dx": -60, "dy": 0, "dur": 1.2, "delay": 0.15, "float": 5}},
        },
        "autoLinks": LD_LEGAL_LINKS,
        "overrides": ov,
    }
