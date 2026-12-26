import { configDefaults, defineConfig } from "vitest/config";
import path from "path";

const own = (name: string) => path.resolve(__dirname, "node_modules", name);

export default defineConfig({
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          exclude: [...configDefaults.exclude, "**/*.dom.test.tsx"],
        },
      },
      {
        // Real components in a DOM. Web renders with its own React 18 while
        // hoisted packages (react-redux, Radix, use-sync-external-store) sit
        // beside mobile's React 19; Next aliases React for the build, and this
        // project does the same for its tests.
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["**/*.dom.test.tsx"],
          setupFiles: ["./vitest.dom-setup.ts"],
          server: { deps: { inline: [/react-redux/, /@radix-ui/, /@floating-ui/, /cmdk/, /react-markdown/, /hast-util-to-jsx-runtime/] } },
        },
        resolve: { alias: { react: own("react"), "react-dom": own("react-dom") } },
      },
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
