# 龍洞館手機版設定產生器 → src/_data/ld_mobile.json（格式見 scripts/mobile-blocks.js 開頭）
# 龍洞館每頁頁首頁尾的元素 id 都不一樣，所以頁尾 blocks 寫在每頁（pages.<頁>.footer.blocks）
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def footer(heading, book, contact, brand, company, legal, social, copy, band=(0, 0, 1440, 600)):
    return {"bg": {"none": True, "color": "#0b3051"}, "pad": "0 0 40px", "blocks": [
        {"band": list(band), "fish": False, "img": True},
        {"items": [{"ref": heading, "fs": 28}], "pad": "4px 22px 0"},
        {"items": [book, contact], "cls": "btns"},
        {"items": [{"ref": brand, "fs": 19}, company], "cls": "rule", "gap": 10},
        {"items": [legal, social], "cls": "row top"},
        {"items": [{"ref": copy, "fs": 14}]},
    ]}


def legal_open(items, title):
    return {"pad": "0 0 24px", "blocks": [{"items": [items[0], {"ref": title, "fs": 36}] + items[1:], "pad": "36px 22px 0", "gap": 10}]}


D = {
    "_說明": "龍洞館手機版（≤768px）設定，由 scripts/longdong/ld_mobile.py 產生，不要手改。self＝每頁用自己的頁首頁尾。",
    "self": True,
    # 手機頁首：logo 從每頁開場底圖切；館別切換鈕手機上不放頁首，改在選單最後一行（綠島館 ⇄ 龍洞館）
    "header": {"src": True, "logo": [40, 15, 341, 126]},
    "pages": {
        "ld_terms": {
            "headHide": ["LB7YjyKrMgnzV9qs", "LBPZg1pdw04gsSRP", "LB07MYlZ2Knt038L"],
            "open": dict(legal_open(["LB5kn9qZmF9ZydQq", "LB0CBvhGFv15nSs3"], "LBDyPbp22rZwrgl2"), bg={"crop": [140, 580]}),
            "c1": {"bg": {"x": 40}, "pad": "24px 0", "gap": 12},
            "c2": {"bg": {"x": 40}, "pad": "24px 0", "gap": 12},
            "c3": {"bg": {"x": 40}, "pad": "24px 0", "gap": 12},
            # 「還有其他問題？」：底圖裡有 Canva 的白卡，手機上不用底圖、改成接上下兩段的藍（11/07 Ambre：底部不要白底）
            "closing": {"bg": {"none": True, "color": "#1879c8", "shade": "linear-gradient(#1477ca, #1c83c2)"}, "pad": "24px 0 24px", "blocks": [
                {"items": [{"ref": "LBDR98q0msb07Vh6", "fs": 20}, "LBTLprZQH2wmkp9y", "LBbRc3nbmyzN3qdg"], "cls": "card onimg", "gap": 10, "vars": "--mcard:rgba(255,255,255,.94);"}]},
            "footer": footer("LB0nYQT1PXyx6ymf", "LBg127SJxV0PWZf0", "LBmm5ywp9lRf3klN", "LBn54ZwSTbn8pXKX", "LBqqrG3hPgpQTJdB",
                             "LBSTZxNSXy0WjP17", "LB7RsNd6PCq7Vlj4", "LBwYp4cjYPR8zLPG"),
        },
        "ld_privacy": {
            "headHide": ["LBgqQ2DRSdjZ3HhH", "LBsX0lk088yjJ03f", "LB5n30pfrHjqPhHn"],
            "open": dict(legal_open(["LBMjQWhxdM5Htx2m", "LBRSk6FcPWjHbDGQ"], "LBYWLFplWKGNJbh7"), bg={"none": True, "color": "#f5f3ee"}),
            "c1": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "24px 0", "gap": 12},
            "c2": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "24px 0", "gap": 12},
            "c3": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "24px 0 0", "blocks": [
                {"items": ["LBFx0LQxlY54sVvT", "LBZtYvMTQGXCZN7n", "LBNDC5R9xpYPfK6K", "LBQ9NlFD1VYBlCFS", "LB5FqMkTbbVYSLgt", "LBcVmJgbXQQLzZv9", "LBZ8Fc4fpWqMDc42", "LBqyKqw8MVSN0qgm"], "gap": 12},
                {"band": [664, 352, 1328, 760], "img": True, "w": 330, "cls": "nudge"}]},
            "closing": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "0 0 48px", "blocks": [
                {"items": [{"ref": "LBZyVHpSDdyyc0VC", "fs": 20}, "LBKc7fhmkL0gfZVq", "LBh3vhntpkWzhGc5"], "cls": "card", "gap": 10}]},
            "footer": footer("LBdX1d6BSBTZXP7c", "LBSmC8LSTzL20dbW", "LBjc3fsqrybJdjys", "LBHR7RcngMJ2WJs2", "LBhlbLTgzvdYLmrD",
                             "LB5LmCDDhkhbGzp1", "LByFvSgC7g8wfyPr", "LBFFmH9g4LPQHWkj", band=(0, 0, 1440, 560)),
        },
        "ld_refund": {
            "headHide": ["LBXBkJgXXfGn9mZh", "LB9fzLxWqfSVqSSJ", "LBLXyJQDQnfC1sQQ"],
            "open": dict(legal_open(["LBGN9c17tjkW7Mr2", "LBZdJGb6lqlD7bfJ"], "LBF0rYj6wqmngJZH"), bg={"none": True, "color": "#f5f3ee"}),
            # 下方多留 32px：卡片陰影才不會被下一段切掉（12/07 Ambre）
            "c1": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "12px 0 32px", "blocks": [{"items": ["LBx9x4PcPLFf1XZY", "LBdJH7MjV75ZSyjc"], "cls": "card", "gap": 12}]},
            "c2": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "12px 0", "blocks": [
                {"items": ["LBJT1rCLkHZCV3Nj", "LBlRdKtB0Vqb12hT"], "gap": 12, "pad": "0 22px"},
                {"items": [{"ref": "LBwKqRJb3B1nTMjk", "cls": "m-col"}, {"ref": "LB3c7xspz0133GxR", "cls": "m-col"}, {"ref": "LBxw9hfpWGsfGQw8", "cls": "m-col"}, {"ref": "LBDfh3ygfx7JCMs7", "cls": "m-col"}], "cls": "card table"},
                {"items": ["LBN10WVXWWlDK1ll"], "pad": "0 22px"}]},
            "c3": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "12px 0", "blocks": [
                {"items": ["LBKRhntwF37BDK8p", "LByqNz9kbM7bj9wy"], "cls": "card", "gap": 12},
                # 藍倒吊魚：去背圖（ld_refund_fish_m.webp），在空白處左右來回游（12/07 Ambre）
                {"band": [1060, 300, 1325, 480], "img": True, "fish": False, "src": "ld_refund_fish_m.webp", "w": 150, "cls": "swim"}]},
            "closing": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "8px 0 48px", "blocks": [
                {"items": [{"ref": "LBb2R8hpF4CtyVkr", "fs": 20}, "LBgZ8xMvCRZ6SdxV", "LBjPjspftKmXWcYn"], "cls": "card", "gap": 10}]},
            "footer": footer("LB8Fw5Qn8rSQnHyK", "LBY8nnHS9488mnGr", "LB2k7w5s08XLxMXc", "LB1gGyqcbZxQj0bK", "LBHK5lcMnGPJx04C",
                             "LB78HPZM60sVpp4J", "LB4lmtByZJhCkwSR", "LB1mCddBk4YnCM97", band=(0, 0, 1440, 600)),
        },
        "ld_about": {
            "headHide": ["LBjb2LpTnDKkRtns", "LBW9lRVlfBTMfpVL", "LBMb34DFs8jWZZfq"],
            "open": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "0 0 32px", "blocks": [
                {"items": ["LBM9q4b68V36LKd4", {"ref": "LBYrxgC3Mzxxzjb4", "fs": 34}, "LBwr58bwNXNxXnKg"], "pad": "40px 22px 0", "gap": 12},
                {"band": [834, 299, 1440, 857], "w": 340},
                {"band": [147, 588, 501, 942], "fish": False, "img": True, "w": 200},
                {"items": [{"ref": "LBsBjfLDLS4xKdG9", "cls": "m-center"}], "cls": "center"}]},
            "links": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "8px 0 24px", "msgap": 22, "blocks": [
                {"items": [{"ref": "LBCfr0fLds3B3CG7", "fs": 20}, "LBfQH1hkSt5cmx8j", "LB1S56djqfVDVq1s"], "cls": "tline", "gap": 8},
                {"items": [{"ref": "LBcBRLgLWqls1nMF", "fs": 20}, "LBqKfWB4H4x54JRY", "LBTxQK6n243Bg8b1"], "cls": "tline", "gap": 8},
                {"items": [{"ref": "LB9x9RXRW0fKcqCx", "fs": 20}, "LBMSsgY2ZS8lMDSS", "LBlC8FflrSWSBMMK"], "cls": "tline", "gap": 8}]},
            "contact": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "24px 0", "blocks": [
                {"items": [{"ref": "LBFFRz9rTRkD8Bnh", "fs": 30}], "pad": "0 22px"},
                {"items": ["LBvLYlBjLxcsn20J", "LBTyD5Bs2x1bm85H", "LBcCC7wlQWGnxHjr", "LB4kmtqNfW9GCtjj"], "gap": 14},
                {"band": [838, 16, 1403, 856], "w": 240}]},
            "form": {"bg": {"none": True, "color": "#f5f3ee"}, "pad": "24px 0 40px", "msgap": 0, "blocks": [
                {"items": [{"ref": "LBmtSX0gzC0MwkJK", "fs": 22}, "LB69mdFh5L7c08Xf"], "gap": 10, "pad": "0 22px 20px"},
                {"items": ["LB7fSDKfrJ0dkMSv", "#9", "LBND0dTZvJN0PwS4", "#10", "LBTxCp2r0XRhnJGY", "#11", "LBWW19RLHV2Lv8bx", "#12", "LBFZBRb7m67QjmSc", "#13"], "cls": "card ctop flat", "gap": 8},
                {"items": ["#14", "LB6Dhd125hKlWVjf"], "cls": "check card cmid flat"},
                {"items": ["#15", "#16"], "cls": "card cbot flat", "gap": 12}]},
            "footer": footer("LBB8JMZ5KxVtJrHv", "LBzpssyvvCpJnyN2", "LBjxTM7zTKF3ntN4", "LBKTKnp0WVhXG3db", "LB9s65T50khF8VVy",
                             "LBzDDlrgJRvbDV06", "LB8tQ0lCdNCmg4jx", "LBdPc7YsdpJrgLCW", band=(0, 0, 1440, 560)),
        },
    },
}
# 其他頁各自一個檔（scripts/longdong/ld_mobile_<頁>.py，裡面 def page(footer, legal_open): return {...}），有就併進來
import sys, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for n in ["home", "courses", "booking"]:
    try:
        m = importlib.import_module("ld_mobile_" + n)
    except ModuleNotFoundError as e:
        if e.name != "ld_mobile_" + n:
            raise
        continue
    D["pages"]["ld_" + n] = m.page(footer, legal_open)
json.dump(D, open(os.path.join(ROOT, "src", "_data", "ld_mobile.json"), "w"), ensure_ascii=False, indent=1)
print("寫入 ld_mobile.json")
