"use client";
import * as React from "react";
import { createClient } from "@/utils/supabase/client";
import { SEARCH_SIGN_OUT_EVENT } from "@/lib/chrome-actions";
import { SearchSession } from "@/lib/search/session";

const Context = React.createContext<SearchSession | null>(null);
export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [session] = React.useState(
    () =>
      new SearchSession({
        getItem: (key) => window.localStorage.getItem(key),
        setItem: (key, value) => window.localStorage.setItem(key, value),
        removeItem: (key) => window.localStorage.removeItem(key),
      }),
  );
  React.useEffect(() => {
    const auth = createClient().auth;
    let live = true,
      sequence = 0;
    const {
      data: { subscription },
    } = auth.onAuthStateChange((event, value) => {
      if (!live) return;
      sequence++;
      const owner = value?.user.id ?? null,
        prior = session.getSnapshot();
      session.setOwner(
        owner,
        owner ? "signed-in" : "signed-out",
        event === "SIGNED_IN" && prior.auth === "signed-out",
        event === "SIGNED_OUT",
      );
    });
    const issued = sequence;
    void auth.getSession().then(
      ({ data, error }) => {
        if (live && sequence === issued)
          session.setOwner(
            error ? null : (data.session?.user.id ?? null),
            error || !data.session ? "signed-out" : "signed-in",
          );
      },
      () => {
        if (live && sequence === issued) session.setOwner(null, "signed-out");
      },
    );
    const online = () => session.setOnline(navigator.onLine);
    const background = () => {
      if (document.hidden) session.stopAsk();
    };
    const signOut = () => {
      sequence++;
      session.setOwner(null, "signed-out", false, true);
    };
    window.addEventListener(SEARCH_SIGN_OUT_EVENT, signOut);
    online();
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    document.addEventListener("visibilitychange", background);
    return () => {
      live = false;
      subscription.unsubscribe();
      session.setOwner(null, "unknown");
      window.removeEventListener(SEARCH_SIGN_OUT_EVENT, signOut);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      document.removeEventListener("visibilitychange", background);
    };
  }, [session]);
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
export function useSearchSession() {
  const session = React.useContext(Context);
  if (!session) throw new Error("SearchProvider is required");
  const state = React.useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  return { session, state };
}

export function SearchSessionProvider({
  session,
  children,
}: {
  session: SearchSession;
  children: React.ReactNode;
}) {
  return <Context.Provider value={session}>{children}</Context.Provider>;
}
