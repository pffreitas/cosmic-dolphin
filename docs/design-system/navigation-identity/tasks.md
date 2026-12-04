# Side-sheet identity placement · 2026-11-28

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

**Current outcome:** identity-kit lockup live on web and iOS 1.0.0 (30) available in the existing internal TestFlight Beta group; source `738681fd` pushed.
**Active gate:** production delivery complete; signed assets/font, exact web source and Apple/Beta membership verified.
**Next gate / owner:** physical signed-session/spoken accessibility acceptance remains separate / device QA or user.
**Blocker:** none.

User: “Check the logo placement on the menu side sheet ... Make sure both logo and name follow
the logo placement rules defined by the identity kit.” Start at clean source `9aa23ebf` on main,
with only the preceding floating-button completion record/receipt uncommitted; preserve them.
Fresh fetch finds no incoming commits.

The kit's Spacing & name page specifies clear space x = D/8 from visible tips, Inter Semibold,
title case and vertical name centering. Its navigation/reproduction pages recommend the fixed
one-colour masters at compact sizes. Web still used the older glowing mark/capsule, while native
used the flat mark with a square frame and a tight 15px wordmark line. The sheet now uses the kit's
unchanged charcoal/white masters, proportional artboard (859 × 695), 40px width and 8px name gap.
At that width D/8 is 3.44px; the right transparent margin plus name gap exceeds that minimum.

Identity geometry lives in source tokens and generates both clients. The wordmark remains live
Inter Semibold text. Its 20px line avoids cramped glyph bounds. An optical -0.084716796875em shift
centers its actual ink: the kit's exact Inter-600.ttf has 2048-unit metrics (ascent 1984, descent
494), with Cosmic Dolphin ink bounds -1561..418 relative to baseline. The offset corrects the
font's line-box/ink-center difference and scales with the native 1.3x control-label cap.
The font bytes match the kit. Artwork copies match its master SVGs, preserving aspect/orientation.

The new signature is consumed by Sidebar only; other logo placements keep their current behavior.
Navigation destinations, capture, focus events, account ownership and drawer close behavior remain.
Both clients retain at least 44px brand-link touch targets and named home navigation.

## Final local verification

340 native and 421 web tests pass; 11 token-generator tests pass; both typechecks and lint gates
pass with existing warnings. Final focused native accessibility tests pass after focus-padding
changes. Production web build passes. SVG bytes and Inter-600.ttf match the kit exactly.
Web visible-center deltas: +0.049px default, -0.088px at 1.3x; measured tip-to-name gaps are 9.90 /
10.12px, above x = 3.44px. Native screenshot strong-ink centers coincide at default and the
1.3x capped name. Font/category restored to the original `large` value after XXXL proof.

The first web dark capture inherited the dev gallery's light portal theme; set the document
root theme in the fixture and recaptured. Two native captures caught a system appearance
transition / Metro Refreshing banner; rejected and retained in history, then recaptured settled
frames. No app warning suppression or theme/provider behavior changed. Native proof is current
JavaScript/assets in the existing Debug host, separate from a new signed build or physical QA.

## Production delivery

Source `738681fde4e81154d0508f794629b50e2234b024` is pushed. Web workflow 46150505074 succeeded;
deployment `21d10862-ea8f-4fa5-ae8d-b935cc71da45` is ACTIVE at that exact tag. Public SVG bytes
match both kit masters, and served CSS contains the identity geometry/type tokens.

Signed app/extension **1.0.0 (30)** passed signature/profile/shared-entitlement/API/issuer/font
inspection. Both new PNGs and the exact kit Inter-600.ttf are verified in the actual IPA.
IPA SHA-256 `29c4c8ff2811fff9cb860a38ba8c8682ae1d4f034cf71d15bf510e0f5aef1bf7`.
A single submission `3e40a0ad-a283-4a2f-8d88-442e3cf1bfdb` FINISHED at 13:44:41Z on November 28.
Apple is VALID / IN_BETA_TESTING / unexpired; actual membership of build `1db633a0-da68-49b4-9cde-ce1535948d08`
in the existing internal Beta group is verified. No audience expansion, duplicate upload or
backend deployment. [TestFlight](https://appstoreconnect.apple.com/apps/6758127357/testflight/ios) ·
[final receipt](release-evidence.json). Automatic preview jobs failed only on the existing cloud
credit limit; mobile quality passed and the local production build succeeded.

Temporary signing credentials/build workspace removed; signed IPA/restricted raw receipts retained.
Original system appearance/text-size restored, own device claim released, all task servers/browser
closed. Shared Git config and environment/hooks preserved. Source is pushed; this final receipt
and task completion are local documentation. Simulator/asset/signed capability proof remains
separate from physical/session/spoken-accessibility acceptance.
