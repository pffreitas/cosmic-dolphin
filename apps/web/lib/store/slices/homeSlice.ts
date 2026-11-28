import { createSlice, type PayloadAction, type ThunkAction, type UnknownAction } from "@reduxjs/toolkit";
import type { FeedScope, LikeResponse } from "@cosmic-dolphin/api-client";

import { FeedClientAPI } from "@/lib/api/feed-client";
import type { HomeLikeRead, HomeSubject } from "@/components/feed/home-data";

/**
 * Home's view state — docs/specs/2026-11-27-headline-brief-home.md §8.3, §8.6.
 *
 * Memory only: which briefs are expanded, and the heart writes Home owns. It
 * lives in root Redux so it survives opening a bookmark and coming back, and
 * nowhere else, so a relaunch starts collapsed.
 *
 * Every record carries the owner epoch it was made under. The epoch moves on
 * each account transition, so A → B → A cannot revive A's earlier state, and a
 * completion from before a transition is dropped by epoch and operation id
 * rather than by comparing owners.
 */

export interface HomeLikeRecord {
  ownerEpoch: number;
  /** One write per subject. What the heart shows until the reply arrives. */
  pending?: { opId: number; scopeGeneration: number; liked: boolean; count: number; base: { liked: boolean; count: number } };
  /** The latest acknowledged reply, and when it arrived. */
  confirmed?: { liked: boolean; count: number; seq: number };
}

export interface HomeState {
  ownerId: string | null;
  authority: "render" | "session";
  ownerEpoch: number;
  scope: FeedScope | null;
  scopeGeneration: number;
  expansion: { ownerEpoch: number; scope: FeedScope; keys: string[] } | null;
  likes: Record<string, HomeLikeRecord>;
}

const initialState: HomeState = { ownerId: null, authority: "render", ownerEpoch: 0, scope: null, scopeGeneration: 0, expansion: null, likes: {} };

let sequence = 0;
/** One clock for reads issued and replies received, so their order is comparable. */
export function nextHomeSequence(): number {
  return ++sequence;
}

function observeOwner(state: HomeState, ownerId: string | null) {
  if (state.ownerId === ownerId) return;
  state.ownerId = ownerId;
  state.ownerEpoch += 1;
  state.scope = null;
  state.scopeGeneration += 1;
  state.expansion = null;
  state.likes = {};
}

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
    homeScopeEntered(state, action: PayloadAction<{ ownerId: string; scope: FeedScope }>) {
      if (state.ownerId !== action.payload.ownerId || state.scope === action.payload.scope) return;
      state.scope = action.payload.scope;
      state.scopeGeneration += 1;
      state.expansion = null;
      for (const [key, record] of Object.entries(state.likes)) {
        if (record.pending) record.confirmed = undefined;
        else delete state.likes[key];
      }
    },
    expansionToggled(state, action: PayloadAction<{ ownerId: string; scope: FeedScope; key: string }>) {
      const { ownerId, scope, key } = action.payload;
      if (ownerId !== state.ownerId) return;
      const current =
        state.expansion && state.expansion.scope === scope && state.expansion.ownerEpoch === state.ownerEpoch
          ? state.expansion
          : { ownerEpoch: state.ownerEpoch, scope, keys: [] };
      current.keys = current.keys.includes(key) ? current.keys.filter((k) => k !== key) : [...current.keys, key];
      state.expansion = current;
    },
    likeStarted(state, action: PayloadAction<{ ownerEpoch: number; key: string; opId: number; scopeGeneration: number; liked: boolean; count: number; base: { liked: boolean; count: number } }>) {
      const { ownerEpoch, key, opId, scopeGeneration, liked, count, base } = action.payload;
      if (ownerEpoch !== state.ownerEpoch) return;
      const previous = state.likes[key];
      state.likes[key] = {
        ownerEpoch,
        pending: { opId, scopeGeneration, liked, count, base },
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
      if (record.pending.scopeGeneration !== state.scopeGeneration) {
        delete state.likes[key];
        return;
      }
      state.likes[key] = {
        ownerEpoch,
        confirmed: reply ? { liked: reply.isLikedByCurrentUser, count: reply.likeCount, seq } : { ...record.pending.base, seq },
      };
    },
  },
});

export const { accountRendered, accountObserved, homeScopeEntered, expansionToggled } = homeSlice.actions;
export default homeSlice.reducer;

type RootLike = { home: HomeState };

const NONE: string[] = [];

/** Expanded keys for this owner and scope; anything recorded under another is invisible. */
export function selectExpandedKeys(state: RootLike, viewerId: string, scope: FeedScope): string[] {
  const { home } = state;
  const expansion = home.expansion;
  return home.ownerId === viewerId && expansion && expansion.ownerEpoch === home.ownerEpoch && expansion.scope === scope
    ? expansion.keys
    : NONE;
}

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
export function resolveHomeHeart(read: HomeLikeRead, readSeq: number | undefined, record?: HomeLikeRecord, scopeGeneration = 0): HomeHeart {
  if (record?.pending && record.pending.scopeGeneration !== scopeGeneration) return read.known ? { ...read, pending: true } : read;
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
    const scopeGeneration = home.scopeGeneration;
    const opId = ++operations;
    const liked = !shown.liked;
    dispatch(homeSlice.actions.likeStarted({ ownerEpoch, key, opId, scopeGeneration, base: shown, liked, count: Math.max(0, shown.count + (liked ? 1 : -1)) }));
    let reply: LikeResponse | undefined;
    try {
      reply = await FeedClientAPI.setLike(ownerId, subject, liked);
    } catch {
      reply = undefined;
    }
    const current = getState().home.ownerEpoch === ownerEpoch && getState().home.scopeGeneration === scopeGeneration && getState().home.likes[key]?.pending?.opId === opId;
    dispatch(homeSlice.actions.likeSettled({ ownerEpoch, key, opId, reply, seq: nextHomeSequence() }));
    if (!current) return "stale";
    return reply ? "done" : "failed";
  };
}
