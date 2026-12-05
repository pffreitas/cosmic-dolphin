import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { SAFE_ANALYTICS_BOOTSTRAP } from "../telemetry";
function boot(path: string) {
  const events: unknown[][] = [],
    listeners: Record<string, () => void> = {};
  const window = {
    location: new URL(`https://app.example${path}`),
    history: {
      pushState(_s: unknown, _t: string, url: string) {
        window.location = new URL(url, window.location);
      },
      replaceState(_s: unknown, _t: string, url: string) {
        if (url) window.location = new URL(url, window.location);
      },
    },
    addEventListener(name: string, fn: () => void) {
      listeners[name] = fn;
    },
    dataLayer: {
      push(args: IArguments) {
        events.push(Array.from(args));
      },
    },
  };
  vm.runInNewContext(SAFE_ANALYTICS_BOOTSTRAP, { window, URL, Date });
  return {
    window: window as typeof window & { "ga-disable-G-Z7RBS9TF0F": boolean },
    events,
    listeners,
  };
}
describe("private Search telemetry suppression", () => {
  it("disables initial private entry and never puts query/filter/referrer in tag payloads", () => {
    const { window, events } = boot("/search?q=secret&tag=private");
    expect(window["ga-disable-G-Z7RBS9TF0F"]).toBe(true);
    expect(JSON.stringify(events)).not.toContain("secret");
    expect(JSON.stringify(events)).not.toContain("private");
    expect(events.find((e) => e[1] === "page_view")).toBeUndefined();
    expect(events.find((e) => e[0] === "config")?.[2]).toMatchObject({
      send_page_view: false,
      page_location: "https://app.example/search",
      page_referrer: "",
    });
  });
  it("disables the existing tag before push/replace and popstate, including landing-to-Search", () => {
    const { window, events, listeners } = boot("/");
    expect(window["ga-disable-G-Z7RBS9TF0F"]).toBe(false);
    window.history.pushState({}, "", "/search?q=private-query");
    expect(window["ga-disable-G-Z7RBS9TF0F"]).toBe(true);
    window.history.replaceState({}, "", "/search?q=second-secret");
    expect(JSON.stringify(events)).not.toContain("second-secret");
    window.location = new URL("https://app.example/search?q=back-secret");
    listeners.popstate();
    expect(window["ga-disable-G-Z7RBS9TF0F"]).toBe(true);
    expect(JSON.stringify(events)).not.toContain("back-secret");
  });
});
