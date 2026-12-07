# 龍洞館 課程頁手機版設定；ld_mobile.py 會自動併進 pages.ld_courses（排法參考綠島館課程頁 mobile.json pages.courses）


def page(footer, legal_open):
    glass = "card glass"
    return {
        "headHide": ["LBxLZTB5NPSbv6Wz", "LBQt20rgm2670t6p", "LBqCks79GRkvpk8d"],
        # 開場：潛水員照片一塊，下面接標題（深度刻度線手機不放）
        "open": {"bg": {"none": True, "color": "#06215a"}, "pad": "0 0 24px", "blocks": [
            {"band": [0, 140, 1440, 900], "img": True, "fish": False, "cls": "fade"},
            {"items": [{"ref": "LBK34Ffk1wym4njp", "fs": 26}, "LBTF9ZqDRPp3Bccg"], "pad": "8px 22px 0", "gap": 14},
            {"scroll": True}],  # 「向下捲動」：手機用共用的 scroll 區塊（同綠島館首頁），電腦版那個文字元素手機不放
            "hide": ["LDcScrollHint"]},
        "ow": {"bg": {"x": 60, "shade": "linear-gradient(rgba(2,20,60,.45), rgba(2,20,60,.55))"}, "pad": "40px 0", "blocks": [
            {"items": ["LB4dFDYjTymRqYGs", {"ref": "LBpDrKF6rYYkrScm", "fs": 28}, "LBS9sYJrtNRlqlsv", "LBSMnYmQPTXft8nz", "LB9w52YDrv2bxhsS"], "gap": 12},
            {"items": ["LB4GCPSk47y4dWtQ", "LBW9DByfgLdJbDbC"], "cls": "row"}],
            "hide": ["LBXkLzZsvm67J2CD", "LBnPq4dRvr0bS8By"]},
        "aow": {"bg": {"x": 40, "shade": "linear-gradient(rgba(0,25,35,.5), rgba(0,25,35,.6))"}, "pad": "40px 0", "blocks": [
            {"items": ["LBZr97VcQ3JNW10S", {"ref": "LBcHGR4zFWkf0Tnv", "fs": 28}, {"ref": "LBBrNRJny4y0hpyq", "join": True}, "LBwxGPkFSRSHBxC5", "LB3nhVNPB8jDwxhv"], "gap": 12},
            {"items": ["LBSKWpShyNBCtr7C", "LByPtgxF7KZ4NhBn"], "cls": "row"}]},
        # 底圖裡有三張卡片的半透明底、洞口又太亮 → 手機上不用底圖，改成接上下兩段的深藍綠漸層
        "plans": {"bg": {"none": True, "color": "#04202b", "shade": "linear-gradient(#01070b, #062b3a 60%, #0a3446)"}, "msgap": 18, "pad": "40px 0", "blocks": [
            {"items": [{"ref": "LBdCxCGZtfRQr3bJ", "fs": 28}]},
            {"items": [{"ref": "LBRCGtLSPGTqjpCD", "fs": 20}, {"ref": "LBB4hrrzvgfwls16", "join": True}], "cls": glass + " ctop"},
            {"items": ["LBrgWm24vYF2HLxy", "LBwzRl8blK0pfpBB"], "cls": "row " + glass + " cbot"},
            {"items": [{"ref": "LB0BzxqSd4V96Fy2", "fs": 20}, "LByVKHPrSlyJMX2x"], "cls": glass},
            {"items": [{"ref": "LBWF1NvwGwrfDk7q", "fs": 20}, "LB7r24kvJmhl6gZ5"], "cls": glass}]},
        "before": {"bg": {"none": True, "color": "#020d16"}, "pad": "0 0 40px", "blocks": [
            {"band": [480, 0, 1440, 520], "img": True, "fish": False, "cls": "fade"},
            {"items": [{"ref": "LB9sHLZFhWPSG8v8", "fs": 28}, "LBT2FyWs0X1KLS0R"], "gap": 16}]},
        "footer": footer("LB7C3BnPHHPZtdBJ", "LBF8T9QsNGmTMlTV", "LBHgJW3TGgB2cX65", "LBQxRF3sx3fHzvDY", "LBSDGFj4DsFtwGsX",
                         "LBR0SVpKRG7RDq9k", "LBCbWRdqV2zcq1ml", "LBx7FT2CTcfdfk73", band=(0, 0, 1440, 520)),
    }
