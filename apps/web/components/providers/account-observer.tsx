"use client";

import * as React from "react";

import { useAppDispatch } from "@/lib/store/hooks";
import { accountObserved } from "@/lib/store/slices/homeSlice";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/**
 * Tells the store whose session the root layout rendered, on every page.
 *
 * Root Redux outlives navigation, so an account change made anywhere — signing
 * out from the Library, signing in as someone else — purges Home's view state
 * before the next account's first paint, whether or not Home is mounted.
 */
export function AccountObserver({ ownerId }: { ownerId: string | null }) {
  const dispatch = useAppDispatch();
  useIsomorphicLayoutEffect(() => {
    dispatch(accountObserved(ownerId));
  }, [dispatch, ownerId]);
  return null;
}
