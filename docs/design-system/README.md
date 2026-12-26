# Cosmic Dolphin design system

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

**To build or change a screen, read [the design guide](./guide/index.html). It is the only authority**
on how the interface looks and behaves, on the web and in the mobile app. Its examples are drawn from
the shipped components. If the guide and a shipped component disagree, the component is right: correct
the guide in the same change. If any other file here disagrees with the guide, the guide wins.

The guide is plain HTML: open it in a browser, or read the file. Feature specs and the
[functional spec](../functional-spec/README.md) still decide what a screen does.

## The rules that do not bend

The [ten rules](./guide/index.html#rules) are in the guide.

## Mobile scope and token overrides

Web and mobile, including the iOS share panel, read one palette from `tokens.json`. See
[adding or changing a token](./guide/tokens.html#change). Mobile behaviour starts from
[Save and Today's 5](../specs/mobile-reading-app/2026-11-09-save-and-todays-5.md) and the later
amendments listed in [the task router](../README.md#mobile-feature-map).

## What else is here

Read only what the task needs.

| File | What it holds |
| --- | --- |
| [pages.md](./pages.md) | What each web route shows and does. |
| [parity.md](./parity.md) | Where web and mobile differ, how to compare them, native code boundaries, and token generation. |
| [history.md](./history.md) | Dated records: decisions, the accessibility audit, brand choices and the native migration. |
| [components.md](./components.md), [patterns.md](./patterns.md), [foundations.md](./foundations.md) | Short pointers into the guide. `components:check` reads the headings in `components.md`. |
| [components.json](./components.json) | Every part, with its web and mobile file. Checked by `components:check`. |
| [tokens.json](./tokens.json) | Every colour, type role, size and motion value. |
| [tokens.css](./tokens.css) | A generated copy of `apps/web/app/tokens.css`. Do not edit it. |
| [prototypes](./prototypes/README.md) | Early exploration, including the Ember and Graphite directions that were not adopted. Do not copy from it. |

Feature proof records live in the folders beside these files, such as
[home-parity](./home-parity/tasks.md), [save-parity](./save-parity/tasks.md) and
[bookmark-detail-parity](./bookmark-detail-parity/tasks.md).
