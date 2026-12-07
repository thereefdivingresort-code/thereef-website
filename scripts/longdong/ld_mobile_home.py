# 龍洞館 首頁 手機版（≤768px）：ld_mobile.py 會自動併進 ld_mobile.json 的 pages.ld_home
# 排法照綠島館首頁手機版（mobile.json pages.home）：開場文字→照片窗；每段文字＋插圖窗（魚一樣進場、漂浮）；FAQ 全寬；地址＋地圖；頁尾用 footer()
# 插圖窗座標＝這段的相對座標（x0, y0, x1, y1）；span: true＝跨到相鄰段的底圖


def page(footer, legal_open):
    NAVY = "#0f2031"
    CREAM = "#f5f3ef"
    return {
        "headHide": ["LB7JJpqJ3ysvddwL", "LBhXYvK9q3tjk7PJ", "LBnH3D94swX7l1Jn"],
        "open": {"bg": {"none": True, "color": "#0b3051", "shade": "linear-gradient(#0b3051, #3f6f97)"}, "pad": "0 0 0", "blocks": [
            {"items": ["LB5vsHgKZQkpGxlf", {"ref": "LBXw4DS2Ym8kwQpn", "fs": 44}, "LBMGD4nPQP3T40Rd"], "pad": "40px 22px 0", "gap": 12},
            {"items": ["LBPg3KYnPBRDwWJ9", "LB6VdhyY18qZJWWk"], "cls": "btns"},
            # 照片窗只到海平面（y 921）：水面下的淺藍直接接下一段的底圖，不會有兩種比例的淺藍色帶；直線用修圖版拿掉；「0 m 海平面」貼在水面上（longdong.css）
            {"band": [0, 140, 1440, 921], "img": True, "fish": False, "cls": "fade", "texts": ["LBhcj7Bkrq4Blz0H"], "src": "ld_home_s_open_m.webp"},
            ],
            "hide": ["LBVd2TLRvYsrsLvf"]},
        "intro": {"bg": {"x": 30}, "pad": "40px 0 8px", "blocks": [
            {"items": [{"ref": "LBz91pWCK4jhCdLD", "fs": 26}], "pad": "0 22px"},
            {"band": [1080, 230, 1380, 420], "w": 200, "cls": "right"},
            {"scroll": True}]},
        "try": {"bg": {"x": 30}, "pad": "8px 0 40px", "blocks": [
            {"items": ["LBjCLNYRQhQStDlX", {"ref": "LBTChXFDpHkxxT5J", "fs": 28}, {"ref": "LBRcwmCcTDT9qqNN", "join": True}, {"ref": "LBvlqfXHB2CVKhN0", "join": True}], "gap": 12},
            {"items": ["LBgTpPWyRWstSnSF", "LBl2WB1N80GSt4Lf"], "cls": "row"},
            # 體驗潛水照片（跨上一段）
            {"band": [774, -117, 1322, 613], "span": True, "img": True, "fish": False, "cls": "inset", "w": 380}]},
        "reef12": {"bg": {"x": 30}, "pad": "16px 0 40px", "blocks": [
            {"band": [640, 30, 1300, 300], "w": 360},
            {"items": [{"ref": "LBs7rPjxnCCyRSH1", "fs": 64}], "pad": "0 22px"},
            {"band": [10, 500, 470, 862], "w": 260, "cls": "left"},
            {"items": [{"ref": "LBNljD0sQ3ZsjYbX", "fs": 26}, "LBsGG1pMdKRPdRQk"], "gap": 12}]},
        "ow": {"bg": {"x": 100}, "pad": "16px 0 40px", "blocks": [
            {"items": [{"ref": "LBPjFMCT9TcY18cP", "fs": 64}], "pad": "0 22px"},
            {"band": [1060, 20, 1345, 215], "w": 190, "cls": "right"},
            {"items": ["LBGBLHSc6WVq99KC", {"ref": "LB2Sc37FmND9jMTL", "fs": 28}, "LB6FvGc5k7HV5PsP", {"ref": "LBFwN6kYM7nFBZ7r", "join": True}], "gap": 12},
            {"items": ["LBK7FWrS3CF1md6c", "LBHJbJ6YKh1rrHSw"], "cls": "row"},
            # OW 教學照片
            {"band": [70, 190, 619, 795], "img": True, "fish": False, "cls": "inset", "w": 380}]},
        "aow": {"bg": {"x": 25}, "pad": "16px 0 40px", "blocks": [
            {"items": [{"ref": "LB2dtTW2ycrxyk0r", "fs": 64}], "pad": "0 22px"},
            # 軟絲＋沿礁小魚群
            {"band": [820, 0, 1440, 340]},
            {"items": ["LBmZgNfrflCtX463", {"ref": "LB8Y20N6dLQLTM1K", "fs": 28}, {"ref": "LBQMH8vBM2DSvwZV", "join": True}, "LBJBLRnVWFcs9fBr"], "gap": 12},
            {"items": ["LBBfXpd4jxppgmB5", "LBGmhVjFGw9mj1TY"], "cls": "row"},
            {"items": ["LBL3N3TCHmGPVsk2", "LB8CyMjXdCfF19qP"], "gap": 12},
            # 四線笛鯛
            {"band": [150, 320, 640, 650], "w": 320, "cls": "left"}]},
        "creatures": {"bg": {"x": 25}, "pad": "8px 0 24px", "blocks": [
            {"band": [890, 15, 1285, 325], "w": 220, "cls": "right"},
            {"band": [150, 140, 750, 580], "w": 320, "cls": "left"}]},
        "faq": {"bg": {"none": True, "color": NAVY}, "pad": "48px 0 24px", "blocks": [
            {"items": [{"ref": "LBDs2hZMzZlQ3yMG", "fs": 25}, "#1"], "gap": 20}]},
        "location": {"bg": {"none": True, "color": CREAM}, "pad": "0 0 8px", "blocks": [
            # 豆腐岩水彩（從 FAQ 段接過來）
            {"band": [0, -300, 1285, 430], "span": True, "img": True, "fish": False},
            {"items": [{"ref": "LBcWshWLzt3BxsH7", "fs": 28}, {"ref": "LBPxg9jYsQQqS5SG", "join": True}, "LBygdyKXRkLWnQtv", "LBD5StXp8FDM7N9d"], "gap": 14},
            # 地圖插畫（含「綠芙｜龍洞館」標示）
            {"band": [700, 420, 1440, 1060], "img": True, "fish": False}]},
        "footer": footer("LB4C95M0zrP4DnVf", "LBH0zXfcB7jRtkl1", "LB1QKTqsJyzJZxHz", "LBQtSld2zgVqz6lY", "LBQfgnb8bd239LfV",
                         "LB1cKmQkw3JM7PQc", "LB4Cv7tLfQr50ff8", "LB5TNVT7gTP4Jk72", band=(0, 0, 1440, 580)),
    }
