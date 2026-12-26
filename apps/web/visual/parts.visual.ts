import { existsSync, readdirSync, readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";

const GUIDE = path.resolve(__dirname, "../../../docs/design-system/guide");
const PICTURES = path.join(__dirname, "pictures");
const THEMES = ["light", "dark"] as const;
const WIDTHS = [390, 1280];

const examples = readdirSync(path.join(GUIDE, "specimens"))
  .filter((file) => file.endsWith(".html"))
  .map((file) => file.slice(0, -".html".length))
  .sort();

/** How tall the guide shows each example. Dialogs and sheets fill that window. */
const heights = new Map(
  readdirSync(GUIDE)
    .filter((file) => file.endsWith(".html"))
    .flatMap((file) => [...readFileSync(path.join(GUIDE, file), "utf8").matchAll(/<iframe src="specimens\/([\w-]+)\.html"[^>]*?height="(\d+)"/g)])
    .map(([, name, height]) => [name, Number(height)]),
);

const picture = (name: string, theme: string, width: number) => `${name}-${theme}-${width}.png`;

for (const name of examples) {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      test(`${name}, ${theme}, ${width}`, async ({ page }) => {
        const network: string[] = [];
        await page.context().route(/^https?:/, (route) => {
          network.push(route.request().url());
          return route.abort();
        });
        await page.setViewportSize({ width, height: heights.get(name) ?? 600 });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.goto(pathToFileURL(path.join(GUIDE, "specimens", `${name}.html`)).href);
        // Fails on a picture or a font that does not load, rather than
        // photographing the fallback.
        await page.evaluate(async () => {
          const images = [...document.images];
          for (const image of images) image.loading = "eager";
          await Promise.all(images.map((image) => image.decode()));
          await Promise.all([...document.fonts].map((face) => face.load()));
          await document.fonts.ready;
          // Lay the page out again in the real fonts. Without this, one run in
          // ten drew the form dialog's buttons a fraction of a pixel aside.
          document.body.style.display = "none";
          await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
          document.body.style.display = "";
        });
        expect(network, "an example must not need the network").toEqual([]);
        await expect(page).toHaveScreenshot(picture(name, theme, width), { fullPage: true });
      });
    }
  }
}

test("every picture belongs to an example", () => {
  const expected = new Set(examples.flatMap((name) => THEMES.flatMap((theme) => WIDTHS.map((width) => picture(name, theme, width)))));
  const orphans = existsSync(PICTURES) ? readdirSync(PICTURES).filter((file) => !expected.has(file)) : [];
  if (test.info().config.updateSnapshots === "none") expect(orphans).toEqual([]);
  else for (const file of orphans) unlinkSync(path.join(PICTURES, file));
});
