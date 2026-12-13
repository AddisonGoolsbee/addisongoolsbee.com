#!/bin/sh
port=${HOPSPIRE_PORT:-4752}
vite --host 127.0.0.1 --port "$port" --strictPort > "/tmp/hopspire-vite-$port.log" 2>&1 &
pid=$!
i=0
until curl -sf -o /dev/null "http://127.0.0.1:$port/arcade?solo=hopspire"; do
  i=$((i + 1))
  [ "$i" -gt 120 ] && { kill "$pid"; exit 1; }
  sleep 1
done
"$@"
rc=$?
kill "$pid"
exit $rc
