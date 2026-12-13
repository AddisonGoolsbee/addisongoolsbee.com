#!/bin/sh
# sh tests/playtest/hopspire/play.sh <out dir> [seconds] [route] [WxH]
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
mkdir -p /tmp/hopspire
"$root/node_modules/.pnpm/esbuild@0.18.20/node_modules/esbuild/bin/esbuild" "$here/player.ts" --bundle --platform=node --format=esm --external:@playwright/test --log-level=warning --outfile=/tmp/hopspire/player.mjs
exec node "$root/tests/playtest/arcade/record.mjs" hopspire /tmp/hopspire/player.mjs "$1" "${2:-300}" "${3:-game}" "${4:-1280x800}"
