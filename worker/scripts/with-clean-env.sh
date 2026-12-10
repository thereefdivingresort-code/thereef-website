#!/usr/bin/env bash
# 執行指令前，把 CLOUDFLARE_API_TOKEN／CLOUDFLARE_ACCOUNT_ID 裡「不是可見 ASCII」的字元去掉（空白、換行、全形字、不可見字元）。
# 只在這個行程內處理，不寫檔、不印內容。
# 原因：secret 貼上時常多帶結尾換行或看不見的字元，wrangler 會因 "invalid header value" 或驗證格式錯誤而失敗。
set -euo pipefail
CLOUDFLARE_API_TOKEN="$(printf '%s' "${CLOUDFLARE_API_TOKEN:-}" | LC_ALL=C tr -cd '!-~')"
CLOUDFLARE_ACCOUNT_ID="$(printf '%s' "${CLOUDFLARE_ACCOUNT_ID:-}" | LC_ALL=C tr -cd '!-~')"
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
exec "$@"
