# 龍洞館：把 Canva 讀出的元素（只留產生器用得到的欄位）用簡短寫法記下，再展開成 build-canvas-data.py 讀的格式。
# 用法：python3 scripts/longdong/<頁>_elements.py  → 寫出 docs/longdong/<頁>-canva-elements.json
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def T(id, left, top, width, regions, align="start", lh=1.4, ul=False, op=1, height=20):
    """文字：regions＝[(字, 字級, 粗體?, 顏色, 連結), ...]"""
    regs = []
    for g in regions:
        chars, fs, bold, color = g[:4]
        link = g[4] if len(g) > 4 else ""
        regs.append({"characters": chars, "formatting": {"fontSize": fs, "fontWeight": "bold" if bold else "normal", "color": color,
                     "textAlign": align, "decoration": "underline" if ul else "none", "lineHeight": lh, "letterSpacing": 0, "link": link}})
    return {"id": id, "type": "text", "left": left, "top": top, "width": width, "height": height, "opacity": op, "textRegions": regs}


def S(id, left, top, width, height, fill, radius=0, stroke=None, op=1):
    """形狀（按鈕底、卡片、分隔線）"""
    p = {"fill": {"color": {"type": "solid", "color": fill}}, "cornerRounding": radius}
    if stroke:
        p["stroke"] = {"weight": stroke[0], "color": {"type": "solid", "color": stroke[1]}}
    return {"id": id, "type": "shape", "left": left, "top": top, "width": width, "height": height, "opacity": op, "paths": [p]}


def I(id, left, top, width, height, alt=""):
    return {"id": id, "type": "rect", "left": left, "top": top, "width": width, "height": height, "rotation": 0, "alt": alt}


def G(id, children):
    xs = [c["left"] for c in children]; ys = [c["top"] for c in children]
    return {"id": id, "type": "group", "left": min(xs), "top": min(ys), "width": 0, "height": 0, "children": children}


def save(name, source, notes, H, elements):
    out = {"_說明": f"龍洞館設計稿 DAHcCqbH_rg（{source}）。2026-12-06 從 Canva 讀一次，只留產生器用得到的欄位（scripts/longdong/{name}_elements.py 產生）。",
           "source": {"design": "DAHcCqbH_rg", **source} if isinstance(source, dict) else {"design": "DAHcCqbH_rg"},
           "presenter_notes": notes,
           "design_content": {"pages": [{"dimensions": {"width": 1440, "height": H}, "elements": elements}]}}
    p = os.path.join(ROOT, "docs", "longdong", f"{name}-canva-elements.json")
    json.dump(out, open(p, "w"), ensure_ascii=False, indent=1)
    print("寫入", p)
