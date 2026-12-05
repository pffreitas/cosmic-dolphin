import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { AppState } from "react-native";
import { useAuth } from "./AuthContext";
import { SearchController } from "@/lib/search-controller";

const SearchContext = createContext<SearchController | null>(null);
export function SearchProvider({ children }: { children: React.ReactNode }) {
  const { user, ownerEpoch, isLoading, signOutBusy } = useAuth();
  const owner = !isLoading && !signOutBusy ? user?.id : undefined;
  const admission = useRef({ owner, ownerEpoch });
  admission.current = { owner, ownerEpoch };
  const controller = useRef<SearchController | null>(null);
  if (
    !controller.current ||
    controller.current.owner !== owner ||
    controller.current.generation !== ownerEpoch
  ) {
    controller.current?.dispose();
    controller.current = new SearchController(
      owner,
      ownerEpoch,
      () =>
        admission.current.owner === owner &&
        admission.current.ownerEpoch === ownerEpoch,
    );
  }
  const current = controller.current;
  useEffect(() => {
    void current.loadHistory();
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") current.stop();
    });
    return () => {
      listener.remove();
      current.dispose();
    };
  }, [current]);
  return (
    <SearchContext.Provider value={current}>{children}</SearchContext.Provider>
  );
}
export function useNativeSearch() {
  const controller = useContext(SearchContext);
  if (!controller) throw new Error("SearchProvider is missing");
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return { controller, state };
}
