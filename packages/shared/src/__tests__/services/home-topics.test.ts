import { selectTopicShelves, type TopicCandidate } from "../../services/home-topics";

/** Newest first, as the repository returns them. */
const saves = (...tags: string[][]): TopicCandidate[] => tags.map((own, index) => ({ id: `s${index}`, tags: own }));
const times = (count: number, ...tags: string[]) => Array.from({ length: count }, () => tags);

describe("selectTopicShelves", () => {
  it("counts recent saves but does not show them (FR-5: 8 AI Memory saves, 2 of them recent)", () => {
    const [shelf] = selectTopicShelves(saves(...times(8, "ai-memory")), ["s0", "s1"]);
    expect(shelf).toEqual({ topic: "ai-memory", title: "AI Memory", matchingCount: 8, ids: ["s2", "s3", "s4", "s5", "s6", "s7"] });
  });

  it("normalises keys and counts a save once per key", () => {
    const [shelf, ...rest] = selectTopicShelves(saves([" Rust ", "rust"], ["RUST"], ["rust", " "], ["rust"]), []);
    expect(shelf).toMatchObject({ topic: "rust", matchingCount: 4 });
    expect(rest).toEqual([]);
  });

  it("drops a key with fewer than 4 matches, or fewer than 2 unclaimed saves", () => {
    expect(selectTopicShelves(saves(...times(3, "rare")), [])).toEqual([]);
    expect(selectTopicShelves(saves(...times(4, "seen")), ["s0", "s1", "s2"])).toEqual([]);
    expect(selectTopicShelves(saves(...times(4, "seen")), ["s0", "s1"])).toHaveLength(1);
  });

  it("gives a save with several tags to the larger topic only", () => {
    const shelves = selectTopicShelves(saves(...times(3, "big", "small"), ...times(2, "big"), ...times(2, "small")), []);
    expect(shelves.map(({ topic, matchingCount, ids }) => [topic, matchingCount, ids])).toEqual([
      ["big", 5, ["s0", "s1", "s2", "s3", "s4"]],
      ["small", 5, ["s5", "s6"]],
    ]);
  });

  it("does not claim the saves of a key it skips", () => {
    // `b-skipped` has one unclaimed save, s4, which `c` can still use.
    const shelves = selectTopicShelves([
      { id: "r0", tags: ["b-skipped"] }, { id: "r1", tags: ["b-skipped"] }, { id: "r2", tags: ["b-skipped"] }, { id: "r3", tags: ["b-skipped"] },
      { id: "s4", tags: ["b-skipped", "c"] }, { id: "s5", tags: ["c"] }, { id: "s6", tags: ["c"] }, { id: "s7", tags: ["c"] },
    ], ["r0", "r1", "r2", "r3"]);
    expect(shelves.map(({ topic, ids }) => [topic, ids])).toEqual([["c", ["s4", "s5", "s6", "s7"]]]);
  });

  it("ranks by count, then by code point, and stops at three shelves of nine", () => {
    const shelves = selectTopicShelves(saves(...times(4, "\u{1F980}"), ...times(4, "\uFB01"), ...times(4, "b"), ...times(12, "z")), []);
    expect(shelves.map(({ topic, ids }) => [topic, ids.length])).toEqual([["z", 9], ["b", 4], ["\uFB01", 4]]);
  });

  it.each([
    ["ai", "AI"], ["ui-design", "UI Design"], ["rest api", "Rest API"], ["ux--research", "UX Research"], ["machine-learning", "Machine Learning"], ["aids", "Aids"],
  ])("titles %s as %s", (topic, title) => {
    expect(selectTopicShelves(saves(...times(4, topic)), [])[0].title).toBe(title);
  });
});
