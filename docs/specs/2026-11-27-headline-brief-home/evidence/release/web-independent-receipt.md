PASS+NOTES — independent PR271 runtime shipping verification.

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

Candidate fecd37bbb63bc8019c7fa181e2a50bec0af59108; base main d70f739067a4951a50256e50a1b9a4c1ecb63565.

Only production packaging behavior changes: apps/web/Dockerfile includes apps/mobile/dev/home-row-cases.json in the existing COPY list. App source equals merged main and original Sol-approved feature ee102c3f. All tracked build inputs match recorded image build source 5548e6762aa1b4bec95e8d7c2fe6ee1777981510. Independent git diff --exit-code comparisons returned 0.

Inspected committed successful build receipt (compile/TypeScript/prerender/export), then ran the exact cached Linux AMD64 image sha256:79cb14bf252c05943c802ad08a00890072f131976be5673920cd4152877a7af5. Image tag headline-home-web:5548e676 and Docker image/container inspection agree. No rebuild. Prior owned 8 GiB OOM and same-source 16 GiB successful retry retained.

Observed HTTP200 and real public UI at 1280 × 900 / 390 × 844. Scripts, 3 stylesheets and 3 font responses per width returned 200; used Inter/Source Serif 4 loaded. Local Infographic→Visual control responded, confirming hydration. Zero page errors, console warning/error, failed request or HTTP 4xx/5xx. No horizontal overflow at these widths. Inspected screenshots. Full-page screenshots were captured with below-fold lazy images unloaded; viewport screenshots are the landing bootstrap evidence.

Commands (all Docker operations used the explicit owned context):
- colima list; docker context ls; docker --context colima ps --no-trunc --format '{{.ID}} {{.Image}} {{.Status}}'
- colima start --profile headline-brief-proof-20261128 --activate=false
- docker --context colima-headline-brief-proof-20261128 image inspect headline-home-web:5548e676
- docker --context colima-headline-brief-proof-20261128 run --detach --pull=never --platform linux/amd64 --name pr271-runtime-fecd37bb --label task=pr271-runtime-fecd37bb --publish 127.0.0.1:3321:3000 sha256:79cb14bf252c05943c802ad08a00890072f131976be5673920cd4152877a7af5
- curl http://127.0.0.1:3321/ → 200
- playwright-cli -s=pr271-runtime-fecd37bb open about:blank --profile=/tmp/pr271-runtime-fecd37bb-20261128/browser-profile
- playwright-cli -s=pr271-runtime-fecd37bb goto http://127.0.0.1:3321/
- playwright-cli -s=pr271-runtime-fecd37bb --raw run-code --filename=/tmp/pr271-runtime-fecd37bb-20261128/bootstrap-check.js
- playwright-cli -s=pr271-runtime-fecd37bb close
- docker --context colima-headline-brief-proof-20261128 stop/rm pr271-runtime-fecd37bb (separate commands)
- colima stop --profile headline-brief-proof-20261128

Limits: anonymous image public bootstrap with fictional API/auth configuration; no authenticated Home/production account or native/signing/cloud performance claim. Original feature runtime/transport proof remains relevant because Home source is unchanged. This is runtime verification, not another code-review round. Existing three-round Sol ledger unchanged. No unrelated tests, backend builds, native devices, edits, commits, pushes, watch, merge or deployment.

Cleanup confirmed: own browser closed/container removed, own 16 GiB/4 CPU VM stopped with cache retained. Default VM remains 2 GiB/2 CPU, all 8 original container IDs still running, default context unchanged. Port 3321 closed. Checkout and unknown sentinel unchanged.

Evidence: bootstrap-results.json,receipt.json,hashes.json,provided-successful-build.log,image-inspect.json,image-startup.log,landing-viewport-1280.png,landing-viewport-390.png. All in this task-owned directory; no live private data or credentials.

Authorized single runtime verdict comment posted and read back: https://github.com/pffreitas/cosmic-dolphin/pull/271#issuecomment-7246427958
PR live head fecd37bbb63bc8019c7fa181e2a50bec0af59108; Rule ten: 1 passed, 0 pending, 0 failed; no reviews observed and 0 unresolved threads.

Exact source comparisons (all exit 0):
- git diff --exit-code 5548e6762aa1b4bec95e8d7c2fe6ee1777981510 fecd37bbb63bc8019c7fa181e2a50bec0af59108 -- apps packages scripts bun.lock package.json turbo.json
- git diff --exit-code d70f739067a4951a50256e50a1b9a4c1ecb63565 fecd37bbb63bc8019c7fa181e2a50bec0af59108 -- apps packages scripts bun.lock package.json turbo.json ':!apps/web/Dockerfile'
- git diff --exit-code ee102c3fd92aafaca087ecd1d4c1d44f934458c7 d70f739067a4951a50256e50a1b9a4c1ecb63565 -- apps packages scripts bun.lock package.json turbo.json
