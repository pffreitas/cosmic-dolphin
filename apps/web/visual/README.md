# Screenshot tests for the shared web parts

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

One picture of every live example in the design guide
(`docs/design-system/guide/specimens/`), light and dark, at 390 and 1280 wide.
A part that looks different fails **Web part pictures** in CI until someone
accepts the new picture.

The examples are static HTML drawn from the shipped components, so no app
server, data or network is needed. Fonts come from `apps/mobile/assets/fonts`,
motion is off, and CI runs the browser with its network switched off.

## Accept changed pictures

1. If you changed a component or token, run `bun run design:guide` from the repo
   root, commit, and push. The pictures are drawn from the committed examples.
2. Wait for **Web part pictures** to fail. To see what changed, download its
   `web-pictures-report` artifact and open `index.html`: each failure shows
   expected, actual and difference.
3. If the changes are what you meant, on the same commit run:

   ```sh
   bun run --cwd apps/web visual:accept
   ```

   Then commit `apps/web/visual/pictures` and push. It needs `gh`, signed in.

A new example gets its pictures the same way, and pictures of a removed one are
deleted. Pictures are made only by CI, on Linux. Do not make them on your own
machine: its text rendering differs.

## When two branches both change pictures

Do not choose between two versions of a picture, and do not edit one. Neither
shows the merged result.

1. Merge `main` into your branch. Where a picture conflicts, take either side so
   the merge can finish: `git checkout --theirs apps/web/visual/pictures`.
2. Run `bun run design:guide`, which also settles conflicts in the examples.
3. Commit, push, and accept the pictures the failed run draws.

Branches that change different pictures merge without a conflict. CI also runs
on `main`, so if the two changes add up to something neither branch showed, that
run fails. Accept it from a new branch with
`bun run --cwd apps/web visual:accept <run-id>`. To find out before merging, keep
your branch up to date with `main`.

## Running it yourself

`bun run --cwd apps/web visual` checks that every example loads its fonts and
pictures without the network. It compares no pictures outside CI. It needs the
browser once: `bunx playwright install chromium`. An ordinary `bun install` does
not download it.

To move to a new Playwright, change the exact version in `apps/web/package.json`.
CI takes the matching image, and the run will probably redraw every picture.
