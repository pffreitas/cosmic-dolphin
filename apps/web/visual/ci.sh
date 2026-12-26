#!/usr/bin/env bash
# Runs the screenshot tests in the Playwright image that matches the pinned
# package, with no network. Arguments go to `playwright test`.
set -euo pipefail
cd "$(dirname "$0")/../../.."
version=$(node -p 'require("./apps/web/package.json").devDependencies["@playwright/test"]')
docker run --rm --ipc=host --network=none \
  --volume "$PWD:/work" --workdir /work/apps/web --env CI=1 \
  "mcr.microsoft.com/playwright:v$version-noble" \
  npx --no-install playwright test --config visual "$@"
