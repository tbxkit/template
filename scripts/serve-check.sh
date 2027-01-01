#!/usr/bin/env bash
# Builds the app in demo mode, starts it, and opens the pages that render
# Tebex-authored HTML. Run on the oldest Node the app supports (see the
# `min-node` job in .github/workflows/ci.yml): a dependency that only loads on
# newer Node (e.g. `require()` of an ES module) passes every other check on the
# latest Node and then gives a 500 on every page in production.
set -euo pipefail

PORT="${PORT:-3200}"
DEMO_MODE=1 npm run build

DEMO_MODE=1 npx next start --port "$PORT" >serve-check.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT

for _ in $(seq 1 30); do
  curl --silent --output /dev/null "http://127.0.0.1:$PORT/" && break
  sleep 1
done

status=0
for path in / /category/1 /package/100 /cart; do
  code=$(curl --silent --output /dev/null --write-out '%{http_code}' \
    --max-time 30 "http://127.0.0.1:$PORT$path" || true)
  echo "$code $path"
  [ "$code" = 200 ] || status=1
done

# A description is rendered as HTML, not as escaped text.
if ! curl --silent --max-time 30 "http://127.0.0.1:$PORT/package/100" | grep -q '<article class="prose'; then
  echo "no sanitized description on /package/100"
  status=1
fi

if [ "$status" != 0 ]; then
  echo "--- server log"
  tail -40 serve-check.log
fi
exit "$status"
