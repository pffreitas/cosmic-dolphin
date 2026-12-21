import * as React from "react";
import { useStore } from "react-redux";

import type { RootState } from "@/lib/store";
import { likeConfirmed, nextHomeSequence, removalCleared, removalRecorded, type HomeReach } from "@/lib/store/slices/homeSlice";

/** What a write elsewhere did to a save that Home may be holding. */
export interface HomeWrite {
  remove(id: string, reach: HomeReach): void;
  /** The inverse write. It undoes only the reach it is given. */
  restore(id: string, reach: HomeReach): void;
  liked(id: string, liked: boolean, count: number): void;
}

/**
 * Begin a write before sending it, then report what the server accepted. A
 * reply that lands after another account signed in changes nothing.
 */
export function useHomeWrites(): () => HomeWrite {
  const store = useStore<RootState>();
  return React.useCallback(() => {
    const { ownerEpoch } = store.getState().home;
    return {
      remove: (id, reach) => void store.dispatch(removalRecorded({ ownerEpoch, ids: [id], reach, sequence: nextHomeSequence() })),
      restore: (id, reach) => void store.dispatch(removalCleared({ ownerEpoch, ids: [id], reach })),
      liked: (id, liked, count) => void store.dispatch(likeConfirmed({ ownerEpoch, key: `bookmark:${id}`, liked, count, seq: nextHomeSequence() })),
    };
  }, [store]);
}
