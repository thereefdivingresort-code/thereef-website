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
    "header": {"src": True, "logo": [40, 15, 341, 126], "hide": ["LB7YjyKrMgnzV9qs", "LBPZg1pdw04gsSRP", "LB07MYlZ2Knt038L"]},
    "pages": {
        "ld_terms": {
            "open": dict(legal_open(["LB5kn9qZmF9ZydQq", "LB0CBvhGFv15nSs3"], "LBDyPbp22rZwrgl2"), bg={"crop": [140, 580]}),
            "c1": {"bg": {"x": 40}, "pad": "24px 0", "gap": 12},
            "c2": {"bg": {"x": 40}, "pad": "24px 0", "gap": 12},
            "c3": {"bg": {"x": 40}, "pad": "24px 0", "gap": 12},
            "closing": {"bg": {"x": 40}, "pad": "24px 0 24px", "blocks": [
                {"items": [{"ref": "LBDR98q0msb07Vh6", "fs": 20}, "LBTLprZQH2wmkp9y", "LBbRc3nbmyzN3qdg"], "cls": "card onimg", "gap": 10, "vars": "--mcard:rgba(255,255,255,.94);"}]},
            "footer": footer("LB0nYQT1PXyx6ymf", "LBg127SJxV0PWZf0", "LBmm5ywp9lRf3klN", "LBn54ZwSTbn8pXKX", "LBqqrG3hPgpQTJdB",
                             "LBSTZxNSXy0WjP17", "LB7RsNd6PCq7Vlj4", "LBwYp4cjYPR8zLPG"),
        },
    },
}
json.dump(D, open(os.path.join(ROOT, "src", "_data", "ld_mobile.json"), "w"), ensure_ascii=False, indent=1)
print("寫入 ld_mobile.json")
