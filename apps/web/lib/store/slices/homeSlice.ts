import { createSlice, type PayloadAction, type ThunkAction, type UnknownAction } from "@reduxjs/toolkit";
import type { FeedFeedbackRequest, LikeResponse } from "@cosmic-dolphin/api-client";

import { FeedClientAPI } from "@/lib/api/feed-client";
import type { HomeEntry, HomeLikeRead, HomeSectionEntry, HomeSubject } from "@/components/feed/home-data";
import type { HomeRemovals } from "@/components/feed/home-placement";

export interface HomeLikeRecord {
  ownerEpoch: number;
  /** One write per subject. What the heart shows until the reply arrives. */
  pending?: { opId: number; liked: boolean; count: number; base: { liked: boolean; count: number } };
  /** The latest acknowledged reply, and when it arrived. */
  confirmed?: { liked: boolean; count: number; seq: number };
}

/** The block at the top of the window, and the link that was opened from it. */
export interface HomeAnchor {
  key: string;
  /** Distance in px from the top of the window to the top of the block. */
  offset: number;
  href?: string;
}

/**
 * What Home shows until something rebuilds it: docs/specs/2026-12-20-home-feed.md
 * §8.4 "Edition". Raw pages and sections, never placed blocks.
 */
export interface HomeEdition {
  /** The sequence of the read that produced it, so a later read always wins. */
  id: number;
  pages: HomeEntry[][];
  sections: HomeSectionEntry[];
  cursor?: string;
  expanded: string[];
  shelfOffsets: Record<string, number>;
  anchor?: HomeAnchor;
}

export type HomeReach = HomeRemovals[string]["reach"];

export interface HomeFeedback {
  opId: number;
  request: FeedFeedbackRequest;
  /** When the server accepted it. Absent while it is being sent. */
  sequence?: number;
}

export interface HomeState {
  ownerId: string | null;
  authority: "render" | "session";
  ownerEpoch: number;
  edition: HomeEdition | null;
  removals: HomeRemovals;
  feedback: HomeFeedback[];
  /** Saves whose processing ended on this device, by bookmark id, and when. */
  finished: Record<string, number>;
  likes: Record<string, HomeLikeRecord>;
}

const initialState: HomeState = { ownerId: null, authority: "render", ownerEpoch: 0, edition: null, removals: {}, feedback: [], finished: {}, likes: {} };

let sequence = 0;
/** One clock for reads issued and replies received, so their order is comparable. */
export function nextHomeSequence(): number {
  return ++sequence;
}

function observeOwner(state: HomeState, ownerId: string | null) {
  if (state.ownerId === ownerId) return;
  state.ownerId = ownerId;
  state.ownerEpoch += 1;
  state.edition = null;
  state.removals = {};
  state.feedback = [];
  state.finished = {};
  state.likes = {};
}

type Built = { pages: HomeEntry[][]; sections: HomeSectionEntry[]; cursor?: string };

const homeSlice = createSlice({
  name: "home",
  initialState,
  reducers: {
    accountRendered(state, action: PayloadAction<string | null>) {
      if (state.authority === "render") observeOwner(state, action.payload);
    },
    accountObserved(state, action: PayloadAction<string | null>) {
      state.authority = "session";
      observeOwner(state, action.payload);
    },
    /** Server props. They start an edition and never replace one. */
    editionOpened(state, action: PayloadAction<Built & { ownerId: string; id: number }>) {
      const { ownerId, id, pages, sections, cursor } = action.payload;
      if (state.ownerId !== ownerId || state.edition) return;
      state.edition = { id, pages, sections, cursor, expanded: [], shelfOffsets: {} };
    },
    /** A client rebuild whose read began at `read`. */
    editionBuilt(state, action: PayloadAction<Built & { ownerEpoch: number; read: number }>) {
      const { ownerEpoch, read, pages, sections, cursor } = action.payload;
      if (state.ownerEpoch !== ownerEpoch || (state.edition && state.edition.id > read)) return;
      state.edition = { id: read, pages, sections, cursor, expanded: [], shelfOffsets: {} };
      for (const [id, removal] of Object.entries(state.removals)) {
        if (removal.sequence < read) delete state.removals[id];
      }
      state.feedback = state.feedback.filter((entry) => entry.sequence === undefined || entry.sequence > read);
    },
    pageAppended(state, action: PayloadAction<{ ownerEpoch: number; editionId: number; after: string; entries: HomeEntry[]; cursor?: string }>) {
      const { ownerEpoch, editionId, after, entries, cursor } = action.payload;
      const { edition } = state;
      if (state.ownerEpoch !== ownerEpoch || edition?.id !== editionId || edition.cursor !== after) return;
      edition.pages.push(entries);
      edition.cursor = cursor;
    },
    expansionToggled(state, action: PayloadAction<{ ownerId: string; key: string }>) {
      const { ownerId, key } = action.payload;
      if (ownerId !== state.ownerId || !state.edition) return;
      const { expanded } = state.edition;
      state.edition.expanded = expanded.includes(key) ? expanded.filter((held) => held !== key) : [...expanded, key];
    },
    homeLeft(state, action: PayloadAction<{ ownerEpoch: number; editionId: number; shelfOffsets: Record<string, number>; anchor?: HomeAnchor }>) {
      const { ownerEpoch, editionId, shelfOffsets, anchor } = action.payload;
      if (state.ownerEpoch !== ownerEpoch || state.edition?.id !== editionId) return;
      state.edition.shelfOffsets = shelfOffsets;
      state.edition.anchor = anchor;
    },
    entrySaved(state, action: PayloadAction<{ ownerEpoch: number; key: string }>) {
      if (state.ownerEpoch !== action.payload.ownerEpoch) return;
      for (const entry of state.edition?.pages.flat() ?? []) {
        if (entry.kind === "bookmark" && entry.key === action.payload.key) entry.saved = true;
      }
    },
    removalRecorded(state, action: PayloadAction<{ ownerEpoch: number; ids: string[]; reach: HomeReach; sequence: number }>) {
      const { ownerEpoch, ids, reach, sequence } = action.payload;
      if (state.ownerEpoch !== ownerEpoch) return;
      for (const id of ids) {
        const wider = state.removals[id]?.reach === "everywhere" ? "everywhere" : reach;
        state.removals[id] = { reach: wider, sequence };
      }
    },
    removalCleared(state, action: PayloadAction<{ ownerEpoch: number; ids: string[]; reach: HomeReach }>) {
      const { ownerEpoch, ids, reach } = action.payload;
      if (state.ownerEpoch !== ownerEpoch) return;
      for (const id of ids) {
        if (state.removals[id]?.reach === reach) delete state.removals[id];
      }
    },
    feedbackStarted(state, action: PayloadAction<{ ownerEpoch: number; opId: number; request: FeedFeedbackRequest }>) {
      const { ownerEpoch, opId, request } = action.payload;
      if (state.ownerEpoch === ownerEpoch) state.feedback.push({ opId, request });
    },
    feedbackSettled(state, action: PayloadAction<{ ownerEpoch: number; opId: number; accepted: boolean; sequence: number }>) {
      const { ownerEpoch, opId, accepted, sequence } = action.payload;
      const entry = state.feedback.find((sent) => sent.opId === opId);
      if (state.ownerEpoch !== ownerEpoch || !entry) return;
      const { kind, bookmarkId } = entry.request;
      if (accepted && kind !== "not_interested") {
        entry.sequence = sequence;
        return;
      }
      state.feedback = state.feedback.filter((sent) => sent !== entry);
      if (accepted && bookmarkId) state.removals[bookmarkId] = { reach: "everywhere", sequence };
    },
    saveFinished(state, action: PayloadAction<{ ownerEpoch: number; id: string; sequence: number }>) {
      const { ownerEpoch, id, sequence } = action.payload;
      if (state.ownerEpoch === ownerEpoch) state.finished[id] ??= sequence;
    },
    likeStarted(state, action: PayloadAction<{ ownerEpoch: number; key: string; opId: number; liked: boolean; count: number; base: { liked: boolean; count: number } }>) {
      const { ownerEpoch, key, opId, liked, count, base } = action.payload;
      if (ownerEpoch !== state.ownerEpoch) return;
      const previous = state.likes[key];
      state.likes[key] = {
        ownerEpoch,
        pending: { opId, liked, count, base },
        confirmed: previous?.ownerEpoch === ownerEpoch ? previous.confirmed : undefined,
      };
    },
    likeSettled(
      state,
      action: PayloadAction<{ ownerEpoch: number; key: string; opId: number; reply?: LikeResponse; seq: number }>
    ) {
      const { ownerEpoch, key, opId, reply, seq } = action.payload;
      const record = state.likes[key];
      if (ownerEpoch !== state.ownerEpoch || record?.pending?.opId !== opId) return;
      state.likes[key] = {
        ownerEpoch,
        confirmed: reply ? { liked: reply.isLikedByCurrentUser, count: reply.likeCount, seq } : { ...record.pending.base, seq },
      };
    },
    /** A like another screen sent and the server acknowledged. */
    likeConfirmed(state, action: PayloadAction<{ ownerEpoch: number; key: string; liked: boolean; count: number; seq: number }>) {
      const { ownerEpoch, key, liked, count, seq } = action.payload;
      if (ownerEpoch !== state.ownerEpoch) return;
      state.likes[key] = { ...state.likes[key], ownerEpoch, confirmed: { liked, count, seq } };
    },
  },
});

export const {
  accountRendered,
  accountObserved,
  editionOpened,
  editionBuilt,
  pageAppended,
  expansionToggled,
  homeLeft,
  entrySaved,
  removalRecorded,
  removalCleared,
  saveFinished,
  likeConfirmed,
} = homeSlice.actions;
export default homeSlice.reducer;

type RootLike = { home: HomeState };

export function selectLikeRecord(state: RootLike, viewerId: string, key: string): HomeLikeRecord | undefined {
  const { home } = state;
  const record = home.likes[key];
  return home.ownerId === viewerId && record?.ownerEpoch === home.ownerEpoch ? record : undefined;
}

export type HomeHeart =
  | { known: false; count: number }
  | { known: true; liked: boolean; count: number; pending: boolean };

/**
 * What a heart shows. A pending write wins over every read; an acknowledged
 * reply wins over any read not known to have been issued after it.
 */
export function resolveHomeHeart(read: HomeLikeRead, readSeq: number | undefined, record?: HomeLikeRecord): HomeHeart {
  if (record?.pending) return { known: true, liked: record.pending.liked, count: record.pending.count, pending: true };
  if (record?.confirmed && !(readSeq !== undefined && readSeq > record.confirmed.seq)) {
    return { known: true, liked: record.confirmed.liked, count: record.confirmed.count, pending: false };
  }
  return read.known ? { ...read, pending: false } : read;
}

let operations = 0;

/**
 * Send one heart write as the captured owner and reconcile Home to the reply.
 * Resolves `"failed"` only when the failure still belongs to the screen the
 * reader is looking at; a completion from before an account change is `"stale"`.
 */
export function setHomeLike(input: {
  ownerId: string;
  subject: HomeSubject;
  key: string;
  shown: { liked: boolean; count: number };
}): ThunkAction<Promise<"done" | "failed" | "stale" | "busy">, RootLike, unknown, UnknownAction> {
  return async (dispatch, getState) => {
    const { ownerId, subject, key, shown } = input;
    const { home } = getState();
    if (home.ownerId !== ownerId) return "stale";
    if (home.likes[key]?.ownerEpoch === home.ownerEpoch && home.likes[key]?.pending) return "busy";
    const ownerEpoch = home.ownerEpoch;
    const opId = ++operations;
    const liked = !shown.liked;
    dispatch(homeSlice.actions.likeStarted({ ownerEpoch, key, opId, base: shown, liked, count: Math.max(0, shown.count + (liked ? 1 : -1)) }));
    let reply: LikeResponse | undefined;
    try {
      reply = await FeedClientAPI.setLike(ownerId, subject, liked);
    } catch {
      reply = undefined;
    }
    const current = getState().home.ownerEpoch === ownerEpoch && getState().home.likes[key]?.pending?.opId === opId;
    dispatch(homeSlice.actions.likeSettled({ ownerEpoch, key, opId, reply, seq: nextHomeSequence() }));
    if (!current) return "stale";
    return reply ? "done" : "failed";
  };
}

/**
 * Send one piece of feedback. Its rows leave at once and return on failure.
 * `"stale"` is a reply from before an account change.
 */
export function sendHomeFeedback(input: {
  ownerId: string;
  request: FeedFeedbackRequest;
  send?: (request: FeedFeedbackRequest, ownerId: string) => Promise<unknown>;
}): ThunkAction<Promise<"done" | "failed" | "stale">, RootLike, unknown, UnknownAction> {
  return async (dispatch, getState) => {
    const { ownerId, request, send = FeedClientAPI.send } = input;
    const { home } = getState();
    if (home.ownerId !== ownerId) return "stale";
    const { ownerEpoch } = home;
    const opId = ++operations;
    dispatch(homeSlice.actions.feedbackStarted({ ownerEpoch, opId, request }));
    const accepted = await send(request, ownerId).then(() => true, () => false);
    const current = getState().home.ownerEpoch === ownerEpoch;
    dispatch(homeSlice.actions.feedbackSettled({ ownerEpoch, opId, accepted, sequence: nextHomeSequence() }));
    if (!current) return "stale";
    return accepted ? "done" : "failed";
  };
}
