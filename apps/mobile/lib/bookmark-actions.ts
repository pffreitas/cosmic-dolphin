import { useMemo, useSyncExternalStore, useCallback, useEffect } from "react";
import { AppState, AccessibilityInfo, type View } from "react-native";
import { useFocusEffect } from "expo-router";
import type { Bookmark, FeedItem } from "@cosmic-dolphin/api-client";
import { MobileAPI } from "./mobile-api";
import { readWhen, restoreLater, backTimeCopy } from "./read-when";
import { homeRemovals, removalReach } from "./home-removals";
import type { RemovalReach } from "@/components/web-home/placement";
import { nextReadingSequence } from "./reading-sequence";

interface ActionState {
  pendingRemoval?: boolean;
  changes: Record<string, Partial<Bookmark>>;
  hidden: Record<string, boolean>;
  toast?: { message: string; undo?: () => void; failed?: boolean };
}
/** What a story on Home, or a save on its way there, can offer. */
export interface StoryActions {
  done?: () => void;
  later?: () => void;
  tonight?: () => void;
  /** Receives the button, so the menu can open from it. */
  more?: (anchor?: React.RefObject<View | null>) => void;
}
/** In-memory intentions; the server owns the pick snapshot. Shared with the reader. */
export class BookmarkActions {
  private state: ActionState = { changes: {}, hidden: {} };
  private active = true;
  private screenReader = false;
  private timer?: ReturnType<typeof setTimeout>;
  private toastId = 0;
  private versions = new Map<string, number>();
  private requestId = 0;
  private removalRequests = new Set<number>();
  private confirmedPlacement = new Map<string, Pick<Bookmark, "collectionId" | "collectionPath">>();
  private confirmedArchive = new Map<string, boolean>();
  private confirmedLater = new Map<string, Date | null>();
  private confirmedRead = new Map<string, Date | undefined>();
  private confirmedNote = new Map<string, string | null>();
  private pending = new Map<string, Promise<unknown>>();
  private rejected = new Set<string>();
  private changedSequence = new Map<string, number>();
  private deferred?: { id: string; send: () => void };
  private listeners = new Set<() => void>();
  constructor(private userId?: string) {}
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.state;
  private publish(state: ActionState) { if (!this.active) return; this.state = state; this.listeners.forEach(listener => listener()); }
  /** Tells Home what the server now holds, even after this screen closes. */
  private record(bookmark: Bookmark) {
    if (this.userId) homeRemovals.record(this.userId, bookmark.id, this.rejected.has(bookmark.id) ? "everywhere" : removalReach(this.confirmed(bookmark)));
  }
  private confirmed(bookmark: Bookmark) {
    const { id } = bookmark;
    return {
      isArchived: this.confirmedArchive.get(id) ?? bookmark.isArchived,
      readAt: this.confirmedRead.has(id) ? this.confirmedRead.get(id) : bookmark.readAt,
      laterUntil: this.confirmedLater.has(id) ? this.confirmedLater.get(id) : bookmark.laterUntil,
    };
  }
  /** An inverse write shows the save again before the server answers. */
  private restore(bookmark: Bookmark, desired: Partial<Pick<Bookmark, "isArchived" | "readAt" | "laterUntil">>) {
    if (this.userId && homeRemovals.of(this.userId).has(bookmark.id)) homeRemovals.record(this.userId, bookmark.id, removalReach({ ...this.confirmed(bookmark), ...desired }));
  }
  private request(operation: () => Promise<unknown>, rollback: () => void, key: string, accepted?: () => void, removed?: Bookmark) {
    const version = (this.versions.get(key) ?? 0) + 1; this.versions.set(key, version);
    const id = ++this.requestId;
    const removal = /:(read|later|archive)$/.test(key);
    if (removal) { this.removalRequests.add(id); this.publish({ ...this.state, pendingRemoval: true }); }
    const bookmarkId = key.split(":")[0];
    this.changedSequence.set(bookmarkId, nextReadingSequence());
    const prior = this.pending.get(bookmarkId) ?? Promise.resolve();
    // An enqueued, account-bound write outlives the screen; API auth fences account changes.
    const job = prior.then(operation).then(() => {
      this.changedSequence.set(bookmarkId, nextReadingSequence());
      accepted?.();
      if (removed && this.versions.get(key) === version) this.record(removed);
    }).catch(() => {
      this.changedSequence.set(bookmarkId, nextReadingSequence());
      if (this.versions.get(key) !== version) return;
      const latest = id === this.requestId; rollback(); if (removed) this.record(removed); if (latest) this.showToast("Change was not saved. Check your connection.", undefined, true);
    });
    this.pending.set(bookmarkId, job);
    void job.finally(() => {
      if (this.pending.get(bookmarkId) === job) this.pending.delete(bookmarkId);
      if (removal) {
        this.removalRequests.delete(id);
        this.publish({ ...this.state, pendingRemoval: this.removalRequests.size > 0 });
      }
    });
  }
  private showToast(message: string, undo?: () => void, failed = false) {
    if (!this.active) return;
    this.closeToast();
    const id = ++this.toastId;
    const deadline = Date.now() + 8000;
    const guardedUndo = undo ? () => {
      if (id !== this.toastId || Date.now() >= deadline) return;
      clearTimeout(this.timer); this.deferred = undefined; ++this.toastId; undo();
    } : undefined;
    this.publish({ ...this.state, toast: { message, undo: guardedUndo, failed } });
    this.timer = setTimeout(() => { if (id === this.toastId) {
      this.closeToast();
      if (this.screenReader) this.publish({ ...this.state, toast: { message, failed } });
    } }, 8000);
  }
  /** Something else on the screen failed. It takes the place of the last message. */
  fail = (message: string) => { this.showToast(message, undefined, true); };
  setScreenReader = (enabled: boolean) => { this.screenReader = enabled; };
  closeToast = () => {
    clearTimeout(this.timer); ++this.toastId;
    const deferred = this.deferred; this.deferred = undefined;
    this.publish({ ...this.state, toast: undefined }); deferred?.send();
  };
  dispose = () => { clearTimeout(this.timer); this.deferred = undefined; ++this.toastId; this.active = false; this.listeners.clear(); };
  background = () => { this.closeToast(); };
  navigationAway = () => { this.closeToast(); };
  view = (bookmark: Bookmark): Bookmark => ({ ...bookmark, ...this.state.changes[bookmark.id] });
  synchronize = (bookmarks: Bookmark[], readSequence = Infinity) => {
    const changes = { ...this.state.changes }; const hidden = { ...this.state.hidden }; let changed = false;
    for (const bookmark of bookmarks) {
      if (!this.owns(bookmark) || this.pending.has(bookmark.id) || readSequence <= (this.changedSequence.get(bookmark.id) ?? -Infinity)) continue;
      if (changes[bookmark.id] || hidden[bookmark.id]) changed = true;
      delete changes[bookmark.id]; delete hidden[bookmark.id];
      this.confirmedRead.set(bookmark.id, bookmark.readAt);
      this.confirmedNote.set(bookmark.id, bookmark.userNote ?? null);
      this.confirmedLater.set(bookmark.id, bookmark.laterUntil ?? null);
      this.confirmedArchive.set(bookmark.id, bookmark.isArchived ?? false);
      this.confirmedPlacement.set(bookmark.id, { collectionId: bookmark.collectionId, collectionPath: bookmark.collectionPath });
    }
    if (changed) this.publish({ ...this.state, changes, hidden });
  };
  /** Where Home hides a save while its write is on the way. Afterwards the removal record decides. */
  pendingReach = (bookmark: Bookmark): RemovalReach | undefined => {
    if (!this.pending.has(bookmark.id) && this.deferred?.id !== bookmark.id) return;
    return this.state.hidden[bookmark.id] ? "everywhere" : this.state.changes[bookmark.id] && removalReach(this.view(bookmark));
  };
  isVisible = (item: FeedItem) => {
    const b = item.bookmark;
    if (!b) return true;
    if (this.state.hidden[b.id]) return false;
    const own = item.type === "own_save" || item.type === "pending";
    const value = this.view(b);
    return !own || (!value.isArchived && (!value.laterUntil || value.laterUntil.getTime() <= Date.now()));
  };
  reject = (item: FeedItem) => {
    if (!this.active) return;
    const b = item.bookmark;
    if (!b) return;
    const own = item.type === "own_save" || item.type === "pending";
    if (own && !this.owns(b)) return;
    const prior = this.view(b).isArchived ?? false;
    if (!this.confirmedArchive.has(b.id)) this.confirmedArchive.set(b.id, prior);
    let archiveAccepted = false;
    const apply = (hidden: boolean, isArchived: boolean) => this.publish({ ...this.state,
      hidden: { ...this.state.hidden, [b.id]: hidden },
      changes: { ...this.state.changes, [b.id]: { ...this.state.changes[b.id], ...(own ? { isArchived } : {}) } },
    });
    apply(true, true);
    if (!own) this.publish({ ...this.state, pendingRemoval: true });
    if (own) this.request(() => MobileAPI.update(b.id, { isArchived: true }, undefined, this.userId), () => { this.deferred = undefined; apply(false, prior); }, `${b.id}:archive`, () => { archiveAccepted = true; this.confirmedArchive.set(b.id, true); }, b);
    this.showToast("Archived. Cosmic won't pick it again.", () => {
      apply(false, prior); this.publish({ ...this.state, toast: undefined, pendingRemoval: this.removalRequests.size > 0 });
      if (own) this.request(() => MobileAPI.update(b.id, { isArchived: prior }, undefined, this.userId), () => { const archived = this.confirmedArchive.get(b.id) ?? false; apply(archived, archived); }, `${b.id}:archive`, () => this.confirmedArchive.set(b.id, prior), b);
      this.restore(b, { isArchived: prior });
    });
    this.deferred = { id: b.id, send: () => this.request(() => {
      if (own && !archiveAccepted) return Promise.reject(new Error("Archive was not saved"));
      return MobileAPI.notInterested(b.id, this.userId);
    }, () => {
      apply(false, prior);
      if (own && archiveAccepted) this.request(() => MobileAPI.update(b.id, { isArchived: prior }, undefined, this.userId), () => { const archived = this.confirmedArchive.get(b.id) ?? false; apply(archived, archived); }, `${b.id}:archive`, () => this.confirmedArchive.set(b.id, prior), b);
    }, `${b.id}:archive`, () => { this.rejected.add(b.id); }, b) };
  };
  owns = (bookmark: Bookmark) => this.active && !!this.userId && bookmark.userId === this.userId;
  move = (bookmark: Bookmark, collectionId?: string, topic = "Inbox") => {
    if (!this.owns(bookmark)) return;
    const current = this.view(bookmark);
    const prior = { collectionId: current.collectionId, collectionPath: current.collectionPath };
    const desired = { collectionId, collectionPath: collectionId ? [{ id: collectionId, name: topic }] : [] };
    if (!this.confirmedPlacement.has(bookmark.id)) this.confirmedPlacement.set(bookmark.id, prior);
    const apply = (placement: Pick<Bookmark, "collectionId" | "collectionPath">) => this.publish({ ...this.state,
      changes: { ...this.state.changes, [bookmark.id]: { ...this.state.changes[bookmark.id], ...placement } },
    });
    apply(desired);
    this.request(() => MobileAPI.refile(bookmark.id, collectionId, this.userId), () => apply(this.confirmedPlacement.get(bookmark.id)!), `${bookmark.id}:move`, () => this.confirmedPlacement.set(bookmark.id, desired));
    this.showToast(`Moved to ${topic}. Cosmic won't move it again.`, () => {
      apply(prior); this.publish({ ...this.state, toast: undefined });
      this.request(() => MobileAPI.refile(bookmark.id, prior.collectionId, this.userId), () => apply(this.confirmedPlacement.get(bookmark.id)!), `${bookmark.id}:move`, () => this.confirmedPlacement.set(bookmark.id, prior));
    });
  };
  note = (bookmark: Bookmark, userNote: string | null) => {
    if (!this.owns(bookmark) || (userNote?.length ?? 0) > 500) return;
    const prior = this.view(bookmark).userNote ?? null;
    if (!this.confirmedNote.has(bookmark.id)) this.confirmedNote.set(bookmark.id, prior);
    const apply = (value: string | null) => this.publish({ ...this.state,
      changes: { ...this.state.changes, [bookmark.id]: { ...this.state.changes[bookmark.id], userNote: value } },
    });
    apply(userNote);
    this.request(() => MobileAPI.update(bookmark.id, { userNote }, undefined, this.userId), () => apply(this.confirmedNote.get(bookmark.id)!), `${bookmark.id}:note`, () => this.confirmedNote.set(bookmark.id, userNote));
    this.showToast(userNote ? "Note saved" : "Note cleared");
  };
  save = (item: FeedItem) => {
    if (!this.active || !item.bookmark || (item.type !== "followed_save" && item.type !== "reshare")) return;
    this.showToast("Saved to Cosmic Dolphin");
    this.request(() => MobileAPI.saveRecommendation(item.bookmark!.id, this.userId), () => {}, `${item.bookmark.id}:save`);
  };
  done = (bookmark: Bookmark, done = !this.view(bookmark).readAt) => {
    if (!this.owns(bookmark)) return;
    const prior = this.view(bookmark).readAt;
    if (!this.confirmedRead.has(bookmark.id)) this.confirmedRead.set(bookmark.id, prior);
    const desired = done ? new Date() : undefined;
    const apply = (readAt?: Date) => this.publish({ ...this.state, changes: { ...this.state.changes, [bookmark.id]: { ...this.state.changes[bookmark.id], readAt } } });
    apply(desired);
    this.request(() => MobileAPI.read(bookmark.id, done, this.userId), () => apply(this.confirmedRead.get(bookmark.id)), `${bookmark.id}:read`, () => this.confirmedRead.set(bookmark.id, desired), bookmark);
    this.restore(bookmark, { readAt: desired });
    this.showToast(done ? "Marked done" : "Marked not done", () => {
      apply(prior); this.publish({ ...this.state, toast: undefined });
      this.request(() => MobileAPI.read(bookmark.id, !!prior, this.userId), () => apply(this.confirmedRead.get(bookmark.id)), `${bookmark.id}:read`, () => this.confirmedRead.set(bookmark.id, prior), bookmark);
      this.restore(bookmark, { readAt: prior });
    });
  };
  later = (bookmark: Bookmark, when = readWhen("Tonight")!) => {
    if (!this.owns(bookmark)) return;
    const prior = this.view(bookmark).laterUntil ?? null;
    if (!this.confirmedLater.has(bookmark.id)) this.confirmedLater.set(bookmark.id, prior);
    const apply = (laterUntil: Date | null) => this.publish({ ...this.state, changes: { ...this.state.changes, [bookmark.id]: { ...this.state.changes[bookmark.id], laterUntil } } });
    apply(when);
    this.request(() => MobileAPI.update(bookmark.id, { laterUntil: when }, undefined, this.userId), () => apply(restoreLater(this.confirmedLater.get(bookmark.id))), `${bookmark.id}:later`, () => this.confirmedLater.set(bookmark.id, when), bookmark);
    this.showToast(`Back ${backTimeCopy(when)}`, () => {
      const restored = restoreLater(prior);
      apply(restored); this.publish({ ...this.state, toast: undefined });
      this.request(() => MobileAPI.update(bookmark.id, { laterUntil: restored }, undefined, this.userId), () => apply(restoreLater(this.confirmedLater.get(bookmark.id))), `${bookmark.id}:later`, () => this.confirmedLater.set(bookmark.id, restored), bookmark);
      this.restore(bookmark, { laterUntil: restored });
    });
  };
}
export function useBookmarkActions(userId?: string) {
  const controller = useMemo(() => new BookmarkActions(userId), [userId]);
  useFocusEffect(useCallback(() => () => controller.navigationAway(), [controller]));
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(controller.setScreenReader).catch(() => {});
    const accessibility = AccessibilityInfo.addEventListener("screenReaderChanged", controller.setScreenReader);
    const subscription = AppState.addEventListener("change", state => { if (state !== "active") controller.background(); });
    return () => { subscription.remove(); accessibility.remove(); controller.navigationAway(); controller.dispose(); };
  }, [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { controller, state };
}
