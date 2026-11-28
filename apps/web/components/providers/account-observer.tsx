"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch } from "@/lib/store/hooks";
import { accountObserved, accountRendered } from "@/lib/store/slices/homeSlice";
import { createClient } from "@/utils/supabase/client";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

export function AccountObserver({ ownerId }: { ownerId: string | null }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const renderedOwner = React.useRef(ownerId);
  const sessionOwner = React.useRef<{ id: string | null }>();
  useIsomorphicLayoutEffect(() => {
    renderedOwner.current = ownerId;
    dispatch(accountRendered(ownerId));
    if (sessionOwner.current && sessionOwner.current.id !== ownerId) router.refresh();
  }, [dispatch, ownerId, router]);

  React.useEffect(() => {
    const supabase = createClient();
    let live = true;
    let sequence = 0;
    const observe = (id: string | null) => {
      if (!live) return;
      sessionOwner.current = { id };
      dispatch(accountObserved(id));
      if (renderedOwner.current !== id) router.refresh();
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      sequence++;
      observe(session?.user.id ?? null);
    });
    const issued = sequence;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!error && issued === sequence) observe(data.session?.user.id ?? null);
    }, () => {});
    return () => { live = false; subscription.unsubscribe(); };
  }, [dispatch, router, ownerId]);
  return null;
}
