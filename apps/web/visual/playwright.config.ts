import { defineConfig } from "@playwright/test";

/**
 * Screenshot tests for the guide's live examples. See README.md.
 *
 * Pictures are compared only in CI, inside the pinned Playwright image: any
 * other machine draws text differently.
 */
export default defineConfig({
  testDir: ".",
  testMatch: "*.visual.ts",
  outputDir: ".output/results",
  snapshotPathTemplate: "{testDir}/pictures/{arg}{ext}",
  fullyParallel: true,
  workers: 4,
  reporter: [["list"], ["html", { outputFolder: ".output/report", open: "never" }]],
  // Without these Chromium can draw the same page a few pixels differently.
  use: {
    launchOptions: {
      args: ["--disable-partial-raster", "--disable-skia-runtime-opts", "--disable-checker-imaging", "--num-raster-threads=1"],
    },
  },
  // A missing picture is a failure, not something to write silently.
  updateSnapshots: "none",
  ignoreSnapshots: !process.env.CI,
  // Exact: the image is pinned, and a token can move by one shade.
  expect: { toHaveScreenshot: { threshold: 0, maxDiffPixels: 0 } },
});
