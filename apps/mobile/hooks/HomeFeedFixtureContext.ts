import { createContext } from "react";
import type { Href } from "expo-router";
import type { BookmarkLibraryCounts, Collection, ContinueReadingItem, FeedItem } from "@cosmic-dolphin/api-client";
import type { HomeEdition } from "./useHomeFeed";

/** Development gallery data only. Production never mounts this provider. */
export const HomeFeedFixtureContext = createContext<{
  edition: HomeEdition; resume: ContinueReadingItem[]; counts: BookmarkLibraryCounts;
  loading?: boolean; offline?: boolean; hasMore?: boolean; error?: string; now?: Date;
  owner: string;
  /** Stands in for the reader, which needs a session. */
  reader?: (item: FeedItem) => Href;
  readerName: string; readerEmail?: string; collections?: Collection[];
} | undefined>(undefined);
