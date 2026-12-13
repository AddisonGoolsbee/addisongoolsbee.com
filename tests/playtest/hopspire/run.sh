#!/bin/sh
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
mkdir -p /tmp/hopspire
"$root/node_modules/.pnpm/esbuild@0.18.20/node_modules/esbuild/bin/esbuild" "$here/bot.ts" --bundle --platform=node --format=esm --log-level=warning --outfile=/tmp/hopspire/bot.mjs
exec node /tmp/hopspire/bot.mjs "$@"
