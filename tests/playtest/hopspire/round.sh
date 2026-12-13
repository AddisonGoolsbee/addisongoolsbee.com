#!/bin/sh
set -e
round=$1
shift
rm -rf /tmp/hopspire-frozen
mkdir -p /tmp/hopspire-frozen /tmp/hopspire-out/results
rsync -a --exclude /node_modules ./ /tmp/hopspire-frozen/
ln -s "$PWD/node_modules" /tmp/hopspire-frozen/node_modules
cd /tmp/hopspire-frozen
HOPSPIRE_PORT=4753 sh tests/playtest/hopspire/with-server.sh node tests/playtest/hopspire/models.mjs --round="$round" --base=http://127.0.0.1:4753 --out=/tmp/hopspire-out/results "$@"
