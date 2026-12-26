import { FeedItem, HomeSection, HomeSectionKind } from "../types";
import { Bookmark as BookmarkRow } from "../database/schema";
import { FeedRepository } from "../repositories/feed.repository";
import { mapDatabaseRowToBookmark } from "./bookmark.service";
import { findHeroPages, toHomeFeedItem } from "./home-item";
import { selectTopicShelves } from "./home-topics";

/** Home's shelves - docs/functional-spec/05-feed.md § Sections. */

export type HomeSectionsRepository = Pick<
  FeedRepository,
  "findRecentSaves" | "findTopicCandidates" | "findLiveState" | "findPageImages"
>;

/** What installed clients show. They never ask for topics. */
export const RECENT_SAVES_LIMIT = 15;
export const RECENT_SAVES_WITH_TOPICS_LIMIT = 5;

export interface HomeSectionFailure {
  kind: HomeSectionKind;
  error: unknown;
}

export interface HomeSectionsResult {
  /** `recent_saves` first, then topics by size. Empty sections are omitted. */
  sections: HomeSection[];
  /** Sections that failed to load. Omitted from `sections`, never fatal. */
  failures: HomeSectionFailure[];
}

export interface HomeSectionsService {
  getSections(userId: string, options?: { topics?: boolean }): Promise<HomeSectionsResult>;
}

export class HomeSectionsServiceImpl implements HomeSectionsService {
  constructor(private repository: HomeSectionsRepository) {}

  async getSections(userId: string, { topics = false }: { topics?: boolean } = {}): Promise<HomeSectionsResult> {
    const failures: HomeSectionFailure[] = [];
    const rowsOf = async <T>(kind: HomeSectionKind, load: Promise<T[]>): Promise<T[]> => {
      try {
        return await load;
      } catch (error) {
        failures.push({ kind, error });
        return [];
      }
    };

    if (!topics) {
      const saves = await rowsOf("recent_saves", this.repository.findRecentSaves(userId, RECENT_SAVES_LIMIT));
      return { sections: recentSaves(saves.map((row) => ({ type: "own_save", bookmark: mapDatabaseRowToBookmark(row) }))), failures };
    }

    const [recent, candidates] = await Promise.all([
      rowsOf("recent_saves", this.repository.findRecentSaves(userId, RECENT_SAVES_WITH_TOPICS_LIMIT)),
      rowsOf("topic", this.repository.findTopicCandidates(userId)),
    ]);
    // Without a recent shelf nothing is on screen yet, so topics may show any save.
    const shelves = selectTopicShelves(candidates, recent.map((row) => row.id));
    const shelved = await rowsOf("topic", this.repository.findLiveState(userId, shelves.flatMap((shelf) => shelf.ids)));
    const pages = await findHeroPages(this.repository, [...recent, ...shelved]);
    const cards = new Map(shelved.map((row) => [row.id, row]));
    const card = (row: BookmarkRow) => toHomeFeedItem("own_save", row, pages.get(row.id));

    return {
      sections: [
        ...recentSaves(recent.map(card)),
        ...shelves.flatMap(({ ids, ...shelf }): HomeSection[] => {
          const items = ids.flatMap((id) => cards.get(id) ?? []).map(card);
          return items.length > 0 ? [{ kind: "topic", ...shelf, items }] : [];
        }),
      ],
      failures,
    };
  }
}

function recentSaves(items: FeedItem[]): HomeSection[] {
  return items.length > 0 ? [{ kind: "recent_saves", title: "Your last saves", items }] : [];
}
