# 龍洞館 預訂第 1 步 手機版設定（併進 src/_data/ld_mobile.json 的 pages.ld_booking）
# 頁首、頁尾跟關於頁同一組元素（booking_compose.py 從關於頁借來）；選購卡片一張一組，合計列貼在螢幕下緣（ld_booking.css），
# 訂單摘要（跟著捲動的卡片）在手機上排到選購卡片後面。


def page(footer, legal_open):
    BG = {"none": True, "color": "#f5f3ee"}

    def card(title, pend, desc, sel, row, sub, more=(), pick=None):
        items = [{"ref": title, "fs": 19, "cls": "ldb-ttl"}]
        if pend:
            items.append({"ref": pend, "cls": "ldb-pend"})
        items.append(desc)
        if pick:
            items.append(pick)
        items.append(sel)
        items += [{"ref": r, "cls": "ldb-r"} for r in row]
        items.append({"ref": sub, "cls": "ldb-sub"})
        items += list(more)
        return {"items": items, "cls": "card ldb-card", "gap": 12}

    return {
        "headHide": ["LBjb2LpTnDKkRtns", "LBW9lRVlfBTMfpVL", "LBMb34DFs8jWZZfq"],
        "open": {"bg": BG, "pad": "0 0 8px", "hide": ["LBBwJ2Z7QKm2b5Tx"], "blocks": [
            {"items": ["LBzXpDnyHzjnLP2q", {"ref": "LBKvSs5FW46x6hj0", "fs": 30}], "pad": "32px 22px 0", "gap": 10},
            {"items": ["LBFdCZL8VxpkMFLq", "LBt2SPPPS4mbzKfT"], "gap": 8}]},
        "form": {"bg": BG, "pad": "8px 0 0", "blocks": [
            card("LBgHdmCC8rjJrqyB", "LBylZQn8ypL1JxV5", "LBBdx8vzbG8wnbJS", "LBNx4HmMf4C0kx11", ["LBVkZ0T8Qm7C9yrZ", "LBBYB51YZpJMPTxS"], "LB9HPFyKBf72MvSr"),
            card("LB6Ryb5MgQ1YXvgx", "LBFR9w3JW0RMmVNn", "LBgMkP67kjdcxJ2J", "LB6dvk6RFkylM7P1", ["LBKTYRK6qTyVqqTP", "LB10GQN4b16NGFQr"], "LBntGV4KmfbqlnGk",
                 more=["LBw3Xj8q1XGw624v"]),
            card("LBcZWHdSzcFYQ46H", None, "LBFQ9VJCxRqXJ4VY", "LBMfDVJgtkzHzZnN", ["LBvh048klMhWhPC8", "LBPd0vJXdJk5Z3HZ"], "LBQLCKYMQ2lYdLdH"),
            card("LBzMdjdz5k4hgKc7", "LBq5pDYVpMLBFYtS", "LBnb2jNz75j6MPX2", "LBZBMSF6yVCfg1c0", ["LBLcpCq3gtG75jwM", "LBl6rsWJsJPLHC9p"], "LBwGXRy7wNxfGGbZ",
                 more=["LBN0cKjkxKRrnSd6"]),
            card("LB5q7tyvLKtjQsVM", "LB9XkXR7PWqZv8qP", "LBbPs8jp4rFVF9rH", "LBLPSgf7cqPNNn4K", ["LBYMZ4FsryLFCb2V", "LB0r9S1557HGrQdb"], "LB760Tj00kWVdY6X",
                 more=["LBxqpq0F5pL2ZVxs"], pick="LBfllzxYPSrf330h"),
            {"items": ["LB2xWYLxbPY8ppq5", "LBjsvv9lj01YtXR8"], "cls": "ldb-bar"}]},
        "footer": footer("LBB8JMZ5KxVtJrHv", "LBzpssyvvCpJnyN2", "LBjxTM7zTKF3ntN4", "LBKTKnp0WVhXG3db", "LB9s65T50khF8VVy",
                         "LBzDDlrgJRvbDV06", "LB8tQ0lCdNCmg4jx", "LBdPc7YsdpJrgLCW", band=(0, 0, 1440, 560)),
    }
