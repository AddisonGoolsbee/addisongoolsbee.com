#!/usr/bin/env bash
# rp.sh HOST NAME 'JSON ops array'  -> sends the next command to a running repl session, prints its result, fetches its view
set -euo pipefail
host=$1 name=$2 ops=$3
fq="$host.aka.corp.amazon.com"
dir=/tmp/ptrepl/$name
st=/tmp/rp-$host-$name.n
n=$(cat "$st" 2>/dev/null || echo 0)
printf '%s' "$ops" | ssh "$fq" "cat > $dir/cmd-$n.tmp && mv $dir/cmd-$n.tmp $dir/cmd-$n.json; for i in \$(seq 1 2400); do [ -f $dir/out-$n.json ] && break; sleep 0.25; done; cat $dir/out-$n.json" | grep -v $'\e\]0;'
echo $((n + 1)) > "$st"
scp -q "$fq:$dir/v-$n.jpg" "/tmp/rp-$name-$n.jpg" 2>/dev/null && echo "view /tmp/rp-$name-$n.jpg"
