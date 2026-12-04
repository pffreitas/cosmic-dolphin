#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
client=${1:?Pass web or native}
case "$client" in web|native) ;; *) exit 2 ;; esac
fixture_dir=$(mktemp -d)
cleanup() {
  kill -TERM "$server_pid" 2>/dev/null || true
  wait "$server_pid" || true
  rm -rf "$fixture_dir"
}
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres NODE_ENV=test bun --tsconfig-override apps/api/tsconfig.json scripts/serve-for-you-renderer-proof.ts "$fixture_dir/fixture.json" &
server_pid=$!
trap cleanup EXIT
for attempt in {1..100}; do
  test -s "$fixture_dir/fixture.json" && break
  kill -0 "$server_pid"
  sleep 0.1
done
export FOR_YOU_PROOF_FILE="$fixture_dir/fixture.json"
if test "$client" = web; then
  cd apps/web
  bun run test components/feed/__tests__/home-view.dom.test.tsx -t 'opens recovered reading'
else
  cd apps/mobile
  node ../../node_modules/jest/bin/jest.js --runInBand --runTestsByPath components/__tests__/bookmark-actions.test.tsx -t 'opens recovered Home'
fi
