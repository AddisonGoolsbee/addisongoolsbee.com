#!/usr/bin/env bash
# go.sh <label> <session specs...>  (run from the playtest worktree on Cloud 1)
set -euo pipefail
label=$1; shift
pick() {
  best=; bl=
  for h in adgoolsb-3 adgoolsb-4; do
    l=$(ssh -o ConnectTimeout=10 "$h.aka.corp.amazon.com" "cut -d' ' -f1 /proc/loadavg" 2>/dev/null | tr -dc '0-9.')
    if [ -z "$bl" ] || awk "BEGIN{exit !($l < $bl)}"; then best=$h; bl=$l; fi
  done
  echo "$best"
}
host=${PT_HOST:-$(pick)}
stamp=$(TZ=America/Los_Angeles date +%Y-%m-%d-%H%M)-$label
local=$HOME/packages/addisongoolsbee-notes/inbox/playtest/$stamp
echo "host $host -> $local"
mkdir -p "$local"
cd "$HOME/packages/addisongoolsbee-wt/playtest"
set +e
PLAYWRIGHT_PORT=4780 ~/packages/addisongoolsbee-notes/tools/remote-run "$host" --fetch "/tmp/playtest/$stamp" "$local" -- \
  env PLAYWRIGHT_PORT=4780 PT_AUTOPLAY=${PT_AUTOPLAY:-} node scripts/play/run.mjs "--out=/tmp/playtest/$stamp" "$@" 2>&1 | grep -v $'\e\]0;' | tee "$local/run.out"
rc=${PIPESTATUS[0]}
ssh "$host.aka.corp.amazon.com" "rm -rf /tmp/playtest/$stamp" >/dev/null 2>&1
echo "rc $rc -> $local"
exit $rc
