# Home bookmark rows

> Context: **active** — Maintained platform or identity implementation guidance; read only for this feature scope.

The approved [headline and brief spec](../../specs/2026-11-27-headline-brief-home.md) replaces older Home lead, thumbnail, reason, tag and reading-time guidance. It applies to authenticated web and native Home in all three scopes. Other feed renderers retain their current contract.

Rows show source and save age, complete serif headline, the selected brief, followed or reshared actor, and one wrapping footer. Expand comes first, followed by Like, Comment, eligible Save and Share, then More. The row uses 12px top padding, 4px bottom padding and 4px text/control gaps. Web's first row shares the list top inset. Native has no extra list inset. Source domains wrap while age stays together. Targets remain 32px on desktop and 44px on touch. Source targets use the whitespace above their visible text.

The selected plain text is the Cosmic Brief, or a labelled Page description. Expansion reveals the remainder of that same field. Failed and private saves retain honest recovery states. Home renders no content images. Digests retain their complete content and ordered sources with Like only.

The [shared cases](../../../apps/mobile/dev/home-row-cases.json) supply both platforms. Web renders them at `/dev/home?parity=1&state=row-cases`; native renders them at `cosmicdolphin://dev/home?state=rows`. These are development galleries using the actual Home components with synthetic inputs. They do not certify production sessions, signing or spoken accessibility.
