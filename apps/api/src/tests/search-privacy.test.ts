import { describe, it, expect } from "bun:test";
import {
  privateSearchLogUrl,
  searchRequestSerializer,
} from "../search-privacy";
describe("private Search request logging", () => {
  it("suppresses legacy queries and filters while preserving other request paths", () => {
    expect(privateSearchLogUrl("/api/v1/search?q=private&tag=personal")).toBe(
      "/api/v1/search",
    );
    expect(privateSearchLogUrl("/api/v1/bookmarks/search?query=note")).toBe(
      "/api/v1/bookmarks/search",
    );
    expect(
      privateSearchLogUrl("/api/v1/search/v2/facets?kind=tags&cursor=secret"),
    ).toBe("/api/v1/search/v2/facets");
    expect(privateSearchLogUrl("/health?probe=yes")).toBe("/health?probe=yes");
  });
  it("does not serialize request headers, referrers or bodies", () => {
    const request = {
      method: "POST",
      url: "/api/v1/search/v2/query",
      headers: { referer: "/search?q=private" },
      body: { intent: { query: "private note" } },
    };
    expect(JSON.stringify(searchRequestSerializer(request))).not.toContain(
      "private",
    );
  });
});
