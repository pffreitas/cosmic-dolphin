import { FeedItem, HomeSection, HomeSectionKind } from "../types";
import { Bookmark as BookmarkRow } from "../database/schema";
import { FeedRepository } from "../repositories/feed.repository";
import { mapDatabaseRowToBookmark } from "./bookmark.service";

/**
 * Home's sections: the shelves above the ranked For you feed -
 * docs/functional-spec/05-feed.md § Sections.
 *
 * `HOME_SECTIONS` is the whole product decision. Its order is the order on
 * screen, and adding a shelf is one entry here: both clients render every
 * returned section the same way.
 */

export type HomeSectionsRepository = Pick<FeedRepository, "findRecentSaves">;

export interface HomeSectionDefinition {
  kind: HomeSectionKind;
  title: string;
  load(repository: HomeSectionsRepository, userId: string, now: Date): Promise<FeedItem[]>;
}

export const RECENT_SAVES_LIMIT = 15;

export const HOME_SECTIONS: readonly HomeSectionDefinition[] = [
  {
    kind: "recent_saves",
    title: "Your last saves",
    load: async (repository, userId) =>
      (await repository.findRecentSaves(userId, RECENT_SAVES_LIMIT)).map(ownSave),
  },
];

export interface HomeSectionFailure {
  kind: HomeSectionKind;
  error: unknown;
}

export interface HomeSectionsResult {
  /** Registry order, empty sections omitted. */
  sections: HomeSection[];
  /** Sections that failed to load. Omitted from `sections`, never fatal. */
  failures: HomeSectionFailure[];
}

export interface HomeSectionsService {
  getSections(userId: string, now?: Date): Promise<HomeSectionsResult>;
}

export class HomeSectionsServiceImpl implements HomeSectionsService {
  constructor(
    private repository: HomeSectionsRepository,
    private definitions: readonly HomeSectionDefinition[] = HOME_SECTIONS
  ) {}

  async getSections(userId: string, now: Date = new Date()): Promise<HomeSectionsResult> {
    const settled = await Promise.allSettled(
      this.definitions.map((definition) => definition.load(this.repository, userId, now))
    );
    const result: HomeSectionsResult = { sections: [], failures: [] };
    settled.forEach((outcome, index) => {
      const { kind, title } = this.definitions[index];
      if (outcome.status === "rejected") result.failures.push({ kind, error: outcome.reason });
      else if (outcome.value.length > 0) result.sections.push({ kind, title, items: outcome.value });
    });
    return result;
  }
}

function ownSave(row: BookmarkRow): FeedItem {
  return { type: "own_save", bookmark: mapDatabaseRowToBookmark(row) };
}
