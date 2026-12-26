import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedItem } from "@cosmic-dolphin/api-client";

import { toHomeEntries, toHomeSections } from "@/components/feed/home-data";
import { FeedClientAPI } from "@/lib/api/feed-client";
import { makeStore, type AppStore } from "@/lib/store";
import {
  accountObserved,
  accountRendered,
  editionBuilt,
  editionOpened,
  entrySaved,
  expansionToggled,
  homeLeft,
  nextHomeSequence,
  pageAppended,
  removalCleared,
  removalRecorded,
  sendHomeFeedback,
} from "./homeSlice";

vi.mock("@/utils/supabase/client", () => ({ createClient: vi.fn() }));

const item = (id: string) => ({
  type: "followed_save",
  bookmark: { id, title: id, sourceUrl: `https://${id}.example/post`, cosmicTags: [], createdAt: new Date(0) },
}) as unknown as FeedItem;
const page = (...ids: string[]) => toHomeEntries(ids.map(item));

let store: AppStore;
const home = () => store.getState().home;
const heldIds = () => home().edition?.pages.map((entries) => entries.map((entry) => entry.subject.id));
const epoch = () => home().ownerEpoch;
const record = (id: string, reach: "everywhere" | "story") =>
  store.dispatch(removalRecorded({ ownerEpoch: epoch(), ids: [id], reach, sequence: nextHomeSequence() }));
const reaches = () => Object.fromEntries(Object.entries(home().removals).map(([id, entry]) => [id, entry.reach]));
const open = (...ids: string[]) =>
  store.dispatch(editionOpened({ ownerId: "a", id: nextHomeSequence(), pages: [page(...ids)], sections: [], cursor: "next" }));

beforeEach(() => {
  store = makeStore();
  store.dispatch(accountRendered("a"));
});

describe("the held edition", () => {
  it("opens once, and later server props do not replace it", () => {
    open("one", "two");
    open("three");
    expect(heldIds()).toEqual([["one", "two"]]);
  });

  it("ignores an edition rendered for another account", () => {
    store.dispatch(editionOpened({ ownerId: "b", id: nextHomeSequence(), pages: [page("theirs")], sections: [] }));
    expect(home().edition).toBeNull();
  });

  it("appends a page once, after the page whose cursor asked for it", () => {
    open("one");
    const next = { ownerEpoch: epoch(), editionId: home().edition!.id, after: "next", entries: page("two"), cursor: undefined };
    store.dispatch(pageAppended(next));
    store.dispatch(pageAppended(next));
    expect(heldIds()).toEqual([["one"], ["two"]]);
    expect(home().edition!.cursor).toBeUndefined();
  });

  it("drops a page that was requested by the edition before a rebuild", () => {
    open("one");
    const editionId = home().edition!.id;
    const read = nextHomeSequence();
    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read, pages: [page("fresh")], sections: [], cursor: "next" }));
    store.dispatch(pageAppended({ ownerEpoch: epoch(), editionId, after: "next", entries: page("stale") }));
    expect(heldIds()).toEqual([["fresh"]]);
  });

  it("keeps the rebuild that was read last when an earlier one finishes after it", () => {
    open("one");
    const [first, second] = [nextHomeSequence(), nextHomeSequence()];
    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read: second, pages: [page("second")], sections: [] }));
    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read: first, pages: [page("first")], sections: [] }));
    expect(heldIds()).toEqual([["second"]]);
  });

  it("holds expansion, shelf offsets, the anchor and Save until a rebuild starts over", () => {
    open("one");
    store.dispatch(expansionToggled({ ownerId: "a", key: "bookmark:one" }));
    store.dispatch(homeLeft({ ownerEpoch: epoch(), editionId: home().edition!.id, shelfOffsets: { recent_saves: 240 }, anchor: { key: "bookmark:one", offset: 80 } }));
    store.dispatch(entrySaved({ ownerEpoch: epoch(), key: "bookmark:one" }));
    expect(home().edition).toMatchObject({
      expanded: ["bookmark:one"],
      shelfOffsets: { recent_saves: 240 },
      anchor: { key: "bookmark:one", offset: 80 },
      pages: [[{ saved: true }]],
    });

    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read: nextHomeSequence(), pages: [page("one")], sections: [] }));
    expect(home().edition).toMatchObject({ expanded: [], shelfOffsets: {}, pages: [[{ saved: false }]] });
    expect(home().edition!.anchor).toBeUndefined();
  });

  it("is gone with its removals and feedback after another account, even on the way back", () => {
    open("one");
    const before = epoch();
    record("one", "everywhere");
    store.dispatch(accountObserved("b"));
    expect(home()).toMatchObject({ edition: null, removals: {}, feedback: [] });
    store.dispatch(accountObserved("a"));
    expect(home().edition).toBeNull();

    // A write that was sent before the switch lands now.
    store.dispatch(removalRecorded({ ownerEpoch: before, ids: ["one"], reach: "everywhere", sequence: nextHomeSequence() }));
    store.dispatch(editionBuilt({ ownerEpoch: before, read: nextHomeSequence(), pages: [page("one")], sections: [] }));
    expect(home()).toMatchObject({ edition: null, removals: {} });
  });
});

describe("the removal record", () => {
  it("keeps the wider reach when a save is archived and then marked as read", () => {
    record("one", "everywhere");
    record("one", "story");
    expect(reaches()).toEqual({ one: "everywhere" });
  });

  it("clears only what the inverse write undoes", () => {
    record("archived", "everywhere");
    record("read", "story");
    const clear = (id: string, reach: "everywhere" | "story") => store.dispatch(removalCleared({ ownerEpoch: epoch(), ids: [id], reach }));
    clear("archived", "story");
    clear("read", "story");
    expect(reaches()).toEqual({ archived: "everywhere" });
    clear("archived", "everywhere");
    expect(reaches()).toEqual({});
  });

  it("drops the entries a rebuild already knows about and keeps the later ones", () => {
    open("one");
    record("before", "everywhere");
    const read = nextHomeSequence();
    record("during", "story");
    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read, pages: [page("two")], sections: [] }));
    expect(reaches()).toEqual({ during: "story" });
  });

  it("survives opening an edition from server props, whose read time is unknown", () => {
    record("one", "story");
    open("one");
    expect(reaches()).toEqual({ one: "story" });
  });
});

describe("feedback", () => {
  const mute = { kind: "mute_topic", topic: "ai" } as const;

  it("applies at once, returns on failure, and leaves an earlier removal alone", async () => {
    record("one", "story");
    let fail!: (error: Error) => void;
    vi.spyOn(FeedClientAPI, "send").mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    const outcome = store.dispatch(sendHomeFeedback({ ownerId: "a", request: { kind: "not_interested", bookmarkId: "one" } }));
    expect(home().feedback.map((entry) => entry.request)).toEqual([{ kind: "not_interested", bookmarkId: "one" }]);
    expect(reaches()).toEqual({ one: "story" });
    fail(new Error("offline"));
    expect(await outcome).toBe("failed");
    expect(home().feedback).toEqual([]);
    expect(reaches()).toEqual({ one: "story" });
  });

  it("turns an accepted Not interested into a removal, and keeps a mute until a rebuild read after it", async () => {
    vi.spyOn(FeedClientAPI, "send").mockResolvedValue({ success: true } as never);
    open("one");
    await store.dispatch(sendHomeFeedback({ ownerId: "a", request: { kind: "not_interested", bookmarkId: "one" } }));
    await store.dispatch(sendHomeFeedback({ ownerId: "a", request: mute }));
    expect(reaches()).toEqual({ one: "everywhere" });
    expect(home().feedback.map((entry) => entry.request)).toEqual([mute]);

    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read: nextHomeSequence(), pages: [page("two")], sections: [] }));
    expect(home()).toMatchObject({ removals: {}, feedback: [] });
  });

  it("keeps feedback that is still being sent through a rebuild", () => {
    vi.spyOn(FeedClientAPI, "send").mockReturnValueOnce(new Promise(() => undefined));
    void store.dispatch(sendHomeFeedback({ ownerId: "a", request: mute }));
    store.dispatch(editionBuilt({ ownerEpoch: epoch(), read: nextHomeSequence(), pages: [page("two")], sections: toHomeSections([]) }));
    expect(home().feedback.map((entry) => entry.request)).toEqual([mute]);
  });
});
