# 龍洞館 關於與聯絡（Canva DAHcCqbH_rg 第 3 頁 PB07c7HrP3xNXGCS，1440×3900）
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from compact import T, S, I, G, save

W, N, O, TE, BR, PH, CR = "#ffffff", "#12355b", "#ec6c0c", "#2a8a9a", "#7a6a55", "#a39b8b", "#efe8da"
FB = "#f5f3ee"
BOX = (2, "#d9d2c3")

els = [
    # 開場
    T("LBM9q4b68V36LKd4", 154, 222, 700, [("ABOUT　·　關於綠芙", 20, True, TE)], height=24),
    T("LBYrxgC3Mzxxzjb4", 136.005378487604, 277.93305507072694, 822.9173572360229, [("關於綠芙與 KEN", 72, False, N)], lh=1.2, height=86),
    T("LBwr58bwNXNxXnKg", 150.0414551422321, 390.00611014145386, 729.3196630062229,
      [("綠芙The Reef 是由一位叫做KEN的元老級潛水教練所創立 ", 25.9999, True, O), ("\n", 25.9999, True, N),
       ("他是一個60+老屁孩，關於大海的故事，絕對是你能遇過最豐富最多的人，畢竟有點年紀了，還想趁潛不動以前，再去一次世界各地探望以前那些厲害的潛點，所以他不一定會在島上（想他要預約）但一定在某個地方吐泡泡。", 22, False, N)],
      lh=1.7, height=143),
    T("LBsBjfLDLS4xKdG9", 562.4175016155165, 611.9873370708157, 242.67509118561506,
      [("從小在關島長大\n在菲律賓及澳洲長期教學\n\n中英台語多聲道\n30年以上的潛水教學資歷\n水下兇巴巴只是怕你會危險\n水上不正經基本是他的常態\n想去世界各地的潛點問他沒錯他是活字典。", 17.739056966844412, False, N)],
      lh=1.7, height=259.6),
    I("LB65rYCGTFHKLtDK", 147.11305507072723, 588.006110141454, 353.77388985854566, 353.77388985854566, "KEN 照片（圓框）"),
    # 插圖：潛水員與海龜（mediaId MAHc5PfCiH0，rotation −15.82，flipX）；海豚與潛水女孩（MAHc5FJgHeg，rotation 10.45）
    dict(I("LBt1wtYq4mySLyfV", 788.5521540891666, 233.72518200007545, 1022.7234417964614, 681.8156278643077, "潛水員與海龜"), rotation=-15.8151688889261),
    dict(I("LBDvg8x35fBSFp5J", 798.6006146327381, 1267.1909219491085, 574.7987707345234, 862.1981561017849, "海豚與潛水女孩"), rotation=10.445485674069051),
    # 交通／潛水／Fun Dive 三欄
    S("LB23z0G6sTqRFLnJ", 154, 1000, 350, 8, TE),
    S("LBzPkzF8GRyPtMll", 545, 1000, 350, 8, TE),
    S("LBYqYZcBw1Z3B7zJ", 936, 1000, 350, 8, TE),
    T("LBCfr0fLds3B3CG7", 154, 1025, 350, [("Access　交通", 28, True, N)], height=33.4),
    T("LBcBRLgLWqls1nMF", 545, 1025, 350, [("Scuba　潛水", 28, True, N)], height=33.4),
    T("LB9x9RXRW0fKcqCx", 936, 1025, 350, [("Fun Dive　持證潛水", 28, True, N)], height=33.4),
    T("LBfQH1hkSt5cmx8j", 154, 1080, 340, [("台北開車約 1 小時；\n搭台鐵轉 886／791 公車也能到。", 20, False, N)], lh=1.7, height=58),
    T("LBqKfWB4H4x54JRY", 545, 1080, 340, [("PADI OW、AOW、\n雙證聯報與進修課程。", 20, False, N)], lh=1.7, height=58),
    T("LBMSsgY2ZS8lMDSS", 936, 1080, 340, [("岸潛、船潛 Fun Dive，一人也能約。", 20, False, N)], lh=1.7, height=24),
    T("LB1S56djqfVDVq1s", 154, 1190, 300, [("看交通方式 →", 20, True, O)], ul=True, height=24),
    T("LBTxQK6n243Bg8b1", 545, 1190, 300, [("看課程 →", 20, True, O)], ul=True, height=24),
    T("LBlC8FflrSWSBMMK", 936, 1190, 300, [("看 Fun Dive 方案 →", 20, True, O)], ul=True, height=24),
    # 聯絡
    T("LBFFRz9rTRkD8Bnh", 154, 1310, 560, [("＋LINE", 45, True, N)], height=53),
    T("LBvLYlBjLxcsn20J", 154, 1395, 580,
      [("電話｜0936-871-525\n信箱｜", 21, False, N), ("thereef.divingresort@gmail.com", 21, False, N, "mailto:thereef.divingresort@gmail.com"),
       ("\nLINE 官方帳號｜", 21, False, N), ("@011adpiv", 21, False, N, "https://line.me/R/ti/p/@011adpiv"),
       ("\n客服時間｜9:00–18:00\n綠芙登記地址｜台東縣綠島鄉公館村柴口 172 號之 2", 21, False, N)], lh=1.9, height=180.3),
    T("LBTyD5Bs2x1bm85H", 154, 1631.5, 560, [("龍洞館店址與集合點｜", 21.6666, True, N), ("新北市貢寮區和美村龍洞街 62-7 號", 21.6666, True, "#ec6b0c")], lh=1.7, height=25.2),
    T("LBcCC7wlQWGnxHjr", 154, 1698.29, 560,
      [("No. 62-7, Longdong St., Gongliao Dist., New Taipei City, Taiwan\n開車｜國道 1 號接台 62 線，瑞濱下，接台 2 線往宜蘭方向，約 1 小時\n公車｜台鐵瑞芳站轉 886，或台鐵基隆站轉 791，「龍洞灣海洋公園」下車", 17, False, BR)],
      lh=1.8, height=79.8),
    T("LB4kmtqNfW9GCtjj", 150.0414551422321, 1810.09, 560, [("在 Google 地圖開啟 →", 21, True, O), ("　　", 21, True, O), ("查看公車時刻表 →", 21, True, O)], height=24.8),
    # 留言表單
    T("LBmtSX0gzC0MwkJK", 154, 1981.89, 700, [("留言給我們or KEN\n", 28, True, N)], height=72.4),
    T("LB69mdFh5L7c08Xf", 154, 2036.89, 1000, [("請留下聯絡方式與想詢問的方案。", 19, False, BR)], height=22.2),
    S("LBd3mtp3M5wpXb2g", 139.385, 2144.18, 1132, 730, W, 20),
    T("LB7fSDKfrJ0dkMSv", 179.385, 2184.18, 500, [("姓名", 18, True, N)], height=21.4),
    T("LBND0dTZvJN0PwS4", 731.385, 2184.18, 500, [("手機", 18, True, N)], height=21.4),
    S("LBsjPPsZsJCgvMC7", 179.385, 2216.18, 500, 56, FB, 10, stroke=BOX),
    S("LBvc5YCljYkJGnzX", 731.385, 2216.18, 500, 56, FB, 10, stroke=BOX),
    T("LB7hGsbkKCj9WQbK", 199.385, 2232.18, 460, [("你的名字", 18, False, PH)], height=21.4),
    T("LB0qp4kQmtQtgV5F", 751.385, 2232.18, 460, [("09xx-xxx-xxx", 18, False, PH)], height=21.4),
    T("LBTxCp2r0XRhnJGY", 179.385, 2304.18, 500, [("Email", 18, True, N)], height=21.4),
    T("LBWW19RLHV2Lv8bx", 731.385, 2304.18, 500, [("想問的問題", 18, True, N)], height=21.4),
    S("LBt6jpq6KB7Gt615", 179.385, 2336.18, 500, 56, FB, 10, stroke=BOX),
    S("LBLq8VGsWc12FKnR", 731.385, 2336.18, 500, 56, FB, 10, stroke=BOX),
    T("LB0tpXnjCh7vGJGj", 199.385, 2352.18, 460, [("name@example.com", 18, False, PH)], height=21.4),
    T("LBmDSnPv8hfsc3Ht", 751.385, 2352.18, 460, [("請選擇（改期／退訂／其他）　▾", 18, False, PH)], height=21.4),
    T("LBFZBRb7m67QjmSc", 179.385, 2424.18, 500, [("想問的事", 18, True, N)], height=21.4),
    S("LBlL6hr2lrlRjxbQ", 179.385, 2456.18, 1052, 200, FB, 10, stroke=BOX),
    T("LBPbf1fdtDxRlMVZ", 199.385, 2476.18, 1012, [("例如：想跟Ken打打屁，聊聊天...等。", 18, False, PH)], height=21.4),
    S("LBsnwcfVqZVXVm63", 179.385, 2690.18, 24, 24, W, 4, stroke=(2, N)),
    T("LB6Dhd125hKlWVjf", 217.385, 2688.18, 1000, [("我已閱讀並同意〈隱私權政策〉，同意綠芙用這些資料回覆我。", 18, False, N)], height=21.4),
    S("LB1sRDyM0rrMKr6X", 179.385, 2754.18, 200, 56, "#ec6b0c", 28),
    T("LBw3JKkCPrrD3KmH", 179.385, 2769.18, 200, [("送出", 20, True, W)], align="center", height=24),
]

FOOT = G("LBgzWB1Qxr1910Pj", [
    S("LBwxBv6x5Vhhlyyw", -57.107345800186636, 3471.904584071637, 1582.214691600373, 528.82, "#0b3051"),
    S("LBPHgxY0dGT7XMZw", 74.40096049800047, 3542.306384802125, 1313.1218401964843, 11.454991320838646, W, op=0.2),
    I("LBRP0jS9bwxvz0wq", -4.492345800186513, 2846.18, 1452.412345800188, 680, "龍洞岩岸藍白版畫"),
    T("LBB8JMZ5KxVtJrHv", 119.31299606408703, 3452.466140790734, 937.9441715689171, [("準備好下水了嗎？", 49.23698919436075, True, CR)], height=59),
    S("LBzpssyvvCpJnyN2", 578.4175590166506, 3444.5617486990523, 257.9346471814541, 69.74463610307242, "#ec6b0c", 30),
    T("LBNRB7PV8cNMzFyX", 572.7363800975663, 3462.5313090715194, 257.93464718145225, [("預訂課程", 22.08580143263944, True, W)], align="center"),
    S("LBjxTM7zTKF3ntN4", 852.2608483496613, 3444.561748699052, 211.0374386030063, 69.74463610307191, "#0a1c2e", 30, stroke=(2, CR)),
    T("LBQCFQgk9K7vLwSg", 852.2608483496613, 3462.5313090715194, 211.0374386030063, [("聯絡我們", 22.08580143263944, True, CR)], align="center"),
    T("LBKTKnp0WVhXG3db", 125.76868238571393, 3586.2084737668924, 468.9720857844585, [("The Reef 綠芙｜", 25.573, True, CR), ("龍洞館", 25.573, True, O)]),
    T("LB9s65T50khF8VVy", 125.76868238571421, 3644.329003852786, 703.4581286766879, [("潛伴有限公司　統一編號 83201186\nInstagram　@pioneerdiver", 18.5158, False, CR)], lh=1.8, height=55),
    T("LBzDDlrgJRvbDV06", 851.5630721607282, 3644.329003852786, 257.93464718145214, [("服務條款\n隱私權政策\n退款與改期政策", 18.598569627485844, False, CR)], lh=1.8, ul=True, height=87),
    T("LB8tQ0lCdNCmg4jx", 1204.2511859503493, 3676.876500700886, 234.4860428922292, [("Instagram\nLINE 尚未開通", 18.59856962748584, False, CR)], lh=1.8, height=54),
    T("LBdPc7YsdpJrgLCW", 125.76868238571393, 3760.219523852786, 468.9720857844585, [("© 2026 The Reef Diving", 13.364205627685251, False, "#8fa3b8")]),
])

HEAD = G("LBWXQTCcWBDqg3k4", [
    S("LBm3pJB1fGGfSqC3", 0, 0, 1440, 137.85678668236912, "#0b3051"),
    I("LBpH7628nqlZWhTB", 1287.8198798779824, 4.5721810227408355, 111.83704735962927, 137.22337099341019, "太陽"),
    S("LBCvnzXrT4p9D6hl", 1195.7035602804247, 57.24528664374327, 137.85678668236903, 47.265184005383674, "#ec6b0c", 24),
    I("LBdZ6M8zznGrlYdL", 473.7852220296784, 60.088151751363775, 72.42955594064334, 42.371290225276354, "潛水員圖示"),
    I("LBv78xfw9J2wh7Dl", 1358.2043007842483, 34.10811623073117, 53.632955563235406, 45.31984745093391, "魚"),
    I("LBTDXdS9WbMH9STZ", 40.323288195641055, 15.149230809519231, 301.1554720542838, 111.12547391668294, "logo"),
    T("LB2hHtQBxddkKcfS", 633.0227804403316, 66.8646155265564, 557.9772195596684, [("課程　關於　中｜EN", 21.885, False, W)]),
    T("LBcSRN08ZKpPZHBd", 1195.7035602804247, 69.06158264508917, 137.85678668236903, [("預訂", 17.724444002018874, True, W)], align="center"),
])
SWITCH = G("LB4nsLg6BnVWpxvY", [
    S("LBjb2LpTnDKkRtns", 880, 58, 250, 46, "#0b3051", 23, stroke=(2, CR)),
    T("LBW9lRVlfBTMfpVL", 905.1335825850783, 70.3, 70, [("綠島館", 18, False, "#8fa3b8")], align="center"),
    T("LBvbPTsJqV6fPzQ3", 990.0000000000001, 70.3, 30, [("⇄", 18, False, CR)], align="center"),
    T("LBMb34DFs8jWZZfq", 1030.2172768352016, 70.3, 80, [("龍洞館", 18, True, W)], align="center"),
])

save("about", {"page": 3, "pageId": "PB07c7HrP3xNXGCS"},
     "關於與聯絡｜綠芙龍洞館。店址與集合地點同址。待確認：沿用品牌故事待確認；LINE、Email 尚未啟用；留言收件窗口待補", 3900, els + [FOOT, HEAD, SWITCH])
