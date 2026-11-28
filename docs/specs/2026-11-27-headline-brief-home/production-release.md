# Headline/Brief Home production release

| Field | Current outcome, November28,2026 |
|---|---|
| Outcome | PR270 merged at d70f7390; production API/worker ACTIVE on that SHA, API health200 and bookmarks queue startup verified. Web image fix is locally proven and awaiting follow-up PR merge. iOS1.0.0(32) signed and submitted; EAS submissionFINISHED, Apple processing/group assignment pending. |
| Next gate / owner | Parent owns release. Merge the bounded Docker fix after CI, verify exact-SHA web ACTIVE/health, then verify Apple32 VALID/unexpired/IN_BETA_TESTING and the existing Beta group. No user decision is currently required. |
| Authorization | Paulo explicitly requested “Full send this pr to prod.” No data deletion or audience expansion. |
| Source / review | PR270 squash tree equals verifiedee102c3f. Existing three-round SolAPPROVE plus independent shippingPASS+NOTES retained. Docker fix5548e676 changes only one COPY input; reviewed Home/native source is unchanged. |

[Release ledger](./evidence/release/release-ledger.json) records exact source, image, deployment and submission identifiers. [Shipping verdict](./evidence/release/shipping-verdict.md) retains actual runtime and transport proof and its fixture limits. [Signed artifact](./evidence/release/signed-artifact-summary.json) verifies both bundle identities, STORE signatures, production API/issuer,35font hashes and338consumed source files against d70. [Web image bootstrap](./evidence/release/web-image-bootstrap.json) verifies the actual Linux image at desktop/narrow widths with fictional configuration; it is not production-account evidence.

[Failed observations](./evidence/release/failed-release-observations.md) preserve the omitted fixture, owned-VM OOM, Expo quota and invalid flat-font-name assumption. Raw credentials/IPA/build logs stay private. Local EAS CLI27.11.0 and process-scoped Git/GYM settings preserved shared configuration and the maintained native project. One verified production IPA was submitted; no cloud quota retry or billing change.

Physical/session/signing interaction, spoken accessibility/live text resizing, Android production and cloud performance remain distinct from fixture and signed-artifact proof. Original parent landing changes, unknown sentinels and the active review checkout are retained. The task-owned browser/container are closed; the owned Docker VM is stopped with image caches retained. Production completion remains pending until web and Apple/group gates pass.
