Current delivery: [feature PR #273](https://github.com/pffreitas/cosmic-dolphin/pull/273) merged into main at `c7fd5abe37d22f6817bde2279b35fb6b15bf5af6` after both PR checks passed on `2cca2de4`. [Round 4 APPROVE](../round4-review.md) covers the unchanged application inputs, including the supplemental Save correction on `ceaf2bbb`. All four rounds are used. Deployment and native distribution remain separate and unverified. Existing proof and limits below retain their stated boundaries. Earlier delivery restrictions below are historical.

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

# Full-send release-input proof

Both actual Linux images and the fresh contract pipeline pass on
`c7ce46780e1f66ce0e9a16a6fa6efbeb93c65613`. No application code changed in this continuation.
The prepared PR remains unpublished. T3 rejects PR creation through the linked-origin guard.
Merge also lacks current Sol coverage for the supplemental Save fix `13b0dad`.
The existing ledger is exhausted at 3/3. No additional agent or round was started.

## Observed results

[Machine receipt](receipt.json) binds source, image IDs, platform, runtime checks and cleanup.

- [API image](api-image.log) builds for `linux/amd64`, including the generated client and full
  API compiler inputs. Image ID `sha256:c11a794a192533ebab6f7fdce099017209c22a9f92fc6d33d1f72826b4c0e66f`.
- [Worker image](worker-image.log) builds for `linux/amd64`, including its pinned browser.
  Image ID `sha256:434206ab617abdd8cebd5a34f43999c98ee661620f0c553d6f8580eab5768f66`.
- [API runtime](api-smoke.log) boots the packaged app with fictional configuration and no
  external network. `/health` and `/api/v1/status` return 200. The generated client imports.
  The final SIGTERM log is intentional test cleanup. The smoke command exits 0.
- [Packaged worker browser](worker-browser.log) passes the unchanged
  `scripts/test-lightpanda.mjs` under the workflow's 512 MB and one-CPU limit. It verifies
  extraction, redirects, private-network isolation, stalled-JavaScript recovery and public
  HTTPS trust. Container exit is 0, with no OOM kill. No business writes occur.
- [Fresh contract pipeline](fresh-contract.log) uses a clean tracked-source archive, frozen
  dependency installation, Bun 1.3.11 and Temurin Java 17.0.21.1. Full `bun run apispec` exits 0.
  [Generated source comparison](generated-client-comparison.log) is empty. The generated
  client is unchanged. Both fresh and existing compiled OpenAPI have SHA256
  `d21045041c3363b0b91963e31ee9c3498a6dba1968be814937887129de6de876`.

The API image uses its existing Bun 1.2 Alpine base. Worker uses its existing Bun 1.3.11 base.
No Dockerfile, TypeSpec, generated source or product behavior was modified to obtain these results.
The source tar contains tracked files only. It excludes local environment files and dependencies.
Mac Rosetta executes actual amd64 Linux artifacts. This does not measure native cloud performance.

## Failed fixture setup retained

- [Java setup](java-setup-failure.log) fails because the Bun base no longer offers
  `openjdk-17-jre-headless`. The proof moved to pinned Temurin 17 with the same Bun binary.
- [bunx setup](bunx-setup-failure.log) compiles TypeSpec but fails generation because the copied
  toolchain lacked the `bunx` alias. Restoring that standard alias allows the full pipeline to pass.
- [Worker fixture placement](worker-fixture-failure.log) reports a missing test module. Docker
  could not copy a file into the absent `/app/scripts` directory. Copying the directory fixes
  placement. The final test uses the original script and the workflow's network configuration.

These are proof-container setup failures. Tests, image inputs and timeouts were not weakened.

## Resource disposition and delivery

The dedicated `colima-for-you-release-c7ce4678` context used 8 GB and four CPUs. The shared
`colima` context stayed active, with its eight existing containers still running. No shared
container, database or VM configuration was changed. All four proof containers were removed.
The owned profile is stopped. Its tested images are retained for delivery inspection after access
is restored. Remove that owned profile after successful delivery if the artifacts are no longer needed.

No push, PR, CI run, merge, deployment, submission or TestFlight availability occurred.
Resume from [tasks.md](../../tasks.md). The next owner must reconcile live main and the linked
access policy, then obtain current review coverage within an explicitly resolved review budget.
Reuse [ready-pr.md](../../ready-pr.md). The operator's full-send grant remains valid.
