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
            "open": dict(legal_open(["LBMjQWhxdM5Htx2m", "LB8bPPbCPvdzv9Nm", "LBRSk6FcPWjHbDGQ"], "LBYWLFplWKGNJbh7"), bg={"none": True, "color": "#f5f3ee"}),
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
            "open": dict(legal_open(["LBGN9c17tjkW7Mr2", "LB87KDxZklJW2c1Q", "LBZdJGb6lqlD7bfJ"], "LBF0rYj6wqmngJZH"), bg={"none": True, "color": "#f5f3ee"}),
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
    },
}
json.dump(D, open(os.path.join(ROOT, "src", "_data", "ld_mobile.json"), "w"), ensure_ascii=False, indent=1)
print("寫入 ld_mobile.json")
