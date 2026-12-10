#!/usr/bin/env bash
# 重置本機 D1（刪 worker/.wrangler）→ 套 migration → 灌 seed.sql → 跑 ui.cjs。需要已安裝 playwright。
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
WORKER="$(cd "$HERE/../.." && pwd)"
cd "$WORKER"
rm -rf "$WORKER/.wrangler"
export WRANGLER_SEND_METRICS=false
npx wrangler d1 migrations apply thereef-db --local >/dev/null 2>&1
npx wrangler d1 execute thereef-db --local --file="$HERE/seed.sql" >/dev/null 2>&1
cd "$HERE" && timeout 280 node ui.cjs
