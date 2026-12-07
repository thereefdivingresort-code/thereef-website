# 龍洞館 預訂第 1 步：Canva 第 7 頁沒有頁首、頁尾 → 借關於頁（第 3 頁）的頁首、頁尾，組成一整頁再交給 build-canvas-data.py。
#   元素：關於頁頁首（HEAD、SWITCH，y 不動）＋預訂頁全部元素（往下移 HEAD_H）＋關於頁頁尾（FOOT，y 從 FOOT_Y0 移到預訂頁下面）
#         → docs/longdong/booking-page-canva-elements.json
#   底圖：about_base.png 的 y 0–138 ＋ booking_base.png ＋ about_base.png 的 y 2880–3900 → <輸出.png>（寬 1440、高 2918）
#         右側「訂單摘要」白卡從底圖抹掉（網頁上改成跟著捲動的卡片自己畫，見 ld_cfg_booking.py 的 sticky）
# 用法：python3 scripts/longdong/booking_compose.py <about_base.png> <booking_base.png> <輸出.png>
#   接著：python3 scripts/build-canvas-data.py ld_booking <輸出.png>
import copy, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HEAD_H = 138          # 關於頁頁首深藍條高 137.86
FOOT_Y0, FOOT_Y1 = 2880, 3900   # 關於頁頁尾段（ld_pages.py _about 的 footer 段）
BOOK_H = 1760
DY_BOOK = HEAD_H
DY_FOOT = HEAD_H + BOOK_H - FOOT_Y0     # 頁尾往上移（負值）
H = HEAD_H + BOOK_H + (FOOT_Y1 - FOOT_Y0)  # 2918
SUMMARY = (905.874, 371.099, 1285.5, 926.55)  # 訂單摘要白卡（預訂頁座標）
BG = (245, 243, 238)


def shift(e, dy):
    e = copy.deepcopy(e)
    def go(x):
        x["top"] += dy
        for c in x.get("children") or []:
            go(c)
    go(e)
    return e


def elements():
    about = json.load(open(os.path.join(ROOT, "docs/longdong/about-canva-elements.json")))
    book = json.load(open(os.path.join(ROOT, "docs/longdong/booking-canva-elements.json")))
    a_els = {e["id"]: e for e in about["design_content"]["pages"][0]["elements"]}
    els = [shift(e, DY_BOOK) for e in book["design_content"]["pages"][0]["elements"]]
    els.append(shift(a_els["LBgzWB1Qxr1910Pj"], DY_FOOT))           # 頁尾
    els += [copy.deepcopy(a_els["LBWXQTCcWBDqg3k4"]), copy.deepcopy(a_els["LB4nsLg6BnVWpxvY"])]  # 頁首、館別切換鈕
    out = {"_說明": "龍洞館 預訂第 1 步（Canva DAHcCqbH_rg 第 7 頁）＋關於頁（第 3 頁）的頁首、頁尾，由 scripts/longdong/booking_compose.py 組成；"
                    f"預訂頁元素 y＋{DY_BOOK}，頁尾元素 y{DY_FOOT:+d}。",
           "source": {"design": "DAHcCqbH_rg", "pages": [7, 3]},
           "presenter_notes": "",
           "design_content": {"pages": [{"dimensions": {"width": 1440, "height": H}, "elements": els}]}}
    p = os.path.join(ROOT, "docs/longdong/booking-page-canva-elements.json")
    json.dump(out, open(p, "w"), ensure_ascii=False, indent=1)
    print("寫入", p)


def base(about_png, booking_png, out_png):
    from PIL import Image, ImageDraw
    import numpy as np
    a = Image.open(about_png).convert("RGB")
    b = Image.open(booking_png).convert("RGB")
    assert a.size == (1440, 3900) and b.size == (1440, BOOK_H), (a.size, b.size)
    b = b.copy()
    x0, y0, x1, y1 = SUMMARY
    ImageDraw.Draw(b).rectangle((x0 - 3, y0 - 3, x1 + 3, y1 + 3), fill=BG)
    foot = np.array(a.crop((0, FOOT_Y0, 1440, FOOT_Y1))).astype(int)
    # 關於頁米色底 (244,240,235) 跟預訂頁 (245,243,238) 差一點：頁尾上方的米色換成預訂頁的，接縫才看不出來
    near = (np.abs(foot - np.array([244, 240, 235])).max(axis=2) <= 3)
    foot[near] = BG
    foot = Image.fromarray(foot.astype("uint8"), "RGB")
    im = Image.new("RGB", (1440, H), BG)
    im.paste(a.crop((0, 0, 1440, HEAD_H)), (0, 0))
    im.paste(b, (0, HEAD_H))
    im.paste(foot, (0, HEAD_H + BOOK_H))
    im.save(out_png)
    print("寫入", out_png, im.size)


if __name__ == "__main__":
    elements()
    if len(sys.argv) == 4:
        base(*sys.argv[1:])
