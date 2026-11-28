# Side-sheet identity placement · 2026-11-28

**Current outcome:** identity-kit lockup implemented in native and web side sheets.
**Active gate:** local checks/rendered placement proof pass; source push and production delivery next.
**Next gate / owner:** final checks and existing production delivery path / release agent.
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
