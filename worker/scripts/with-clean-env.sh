#!/usr/bin/env bash
# 執行指令前，把 CLOUDFLARE_API_TOKEN／CLOUDFLARE_ACCOUNT_ID 的空白與換行去掉（只在這個行程內，不寫檔、不印內容）。
# 原因：secret 貼上時常多帶結尾換行，wrangler 會因 "invalid header value" 失敗。
set -euo pipefail
CLOUDFLARE_API_TOKEN="$(printf '%s' "${CLOUDFLARE_API_TOKEN:-}" | tr -d '[:space:]')"
CLOUDFLARE_ACCOUNT_ID="$(printf '%s' "${CLOUDFLARE_ACCOUNT_ID:-}" | tr -d '[:space:]')"
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
exec "$@"
