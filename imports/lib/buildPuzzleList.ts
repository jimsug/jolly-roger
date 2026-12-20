import { indexedById, sortedBy } from "./listUtils";
import type { PuzzleType } from "./models/Puzzles";
import type { TagType } from "./models/Tags";
import {
  type PuzzleGroup,
  puzzleGroupsByRelevance,
  sortPuzzlesByRelevanceWithinPuzzleGroup,
} from "./puzzle-sort-and-group";
import { computeSolvedness } from "./solvedness";
import type { TagSynonymRule } from "./tagNames";

export type PuzzleListSection = {
  key: string;
  puzzles: PuzzleType[];
  subsections: PuzzleListSection[];
  suppressedTagIds: string[];
} & (
  | {
      kind: "tag";
      // Tags that cover exactly the same puzzles, oldest first
      tags: [TagType, ...TagType[]];
      // How the whole group is doing, whatever the search and the solved and
      // locked filters leave showing (#285)
      progress: { unsolved: number; solved: number };
    }
  | { kind: "bookmarked" | "ungrouped" | "deleted" | "all" }
);

export interface PuzzleListInput {
  puzzles: PuzzleType[];
  deletedPuzzles: PuzzleType[] | undefined;
  tags: TagType[];
  bookmarked: Set<string>;
  matchesSearch: ((puzzle: PuzzleType) => boolean) | undefined;
  displayMode: "group" | "unlock";
  showSolved: boolean;
  // "all" for hunts that don't allow locked puzzles
  lockedDisplayMode: "all" | "unlocked" | "locked";
  // Whether the user is hunting remotely, so that puzzles needing someone on
  // site sink within their group
  isOffsite: boolean;
  synonyms: readonly TagSynonymRule[];
}

export interface PuzzleListContents {
  sections: PuzzleListSection[];
  shownCount: number;
  totalCount: number;
  // The solved and locked filters hid every match, so the list shows all of
  // them instead
  fellBackToSolved: boolean;
  // The only live puzzle shown, if there's just one
  singleMatch: PuzzleType | undefined;
}

// Items with no expected answer are always shown, since they're generally
// pinned administrivia.
function isUnsolved(puzzle: PuzzleType) {
  return computeSolvedness(puzzle) !== "solved";
}

type SortWithinGroup = (
  puzzles: PuzzleType[],
  sharedTags: TagType[],
) => PuzzleType[];

function groupSection(
  group: PuzzleGroup,
  shownIds: Set<string>,
  parentSuppressedTagIds: string[],
  sortWithinGroup: SortWithinGroup,
): PuzzleListSection | undefined {
  const { sharedTags } = group;
  const suppressedTagIds = [
    ...parentSuppressedTagIds,
    ...sharedTags.map((tag) => tag._id),
  ];
  const puzzles = sortWithinGroup(
    group.puzzles.filter((puzzle) => shownIds.has(puzzle._id)),
    sharedTags,
  );
  const subsections = group.subgroups
    .map((subgroup) =>
      groupSection(subgroup, shownIds, suppressedTagIds, sortWithinGroup),
    )
    .filter((section) => section !== undefined);
  if (puzzles.length === 0 && subsections.length === 0) {
    return undefined;
  }
  const [oldestTag, ...otherTags] = sharedTags;
  return oldestTag
    ? {
        kind: "tag",
        key: oldestTag._id,
        tags: [oldestTag, ...otherTags],
        progress: groupProgress(group.puzzles),
        puzzles,
        subsections,
        suppressedTagIds,
      }
    : {
        kind: "ungrouped",
        key: "ungrouped",
        puzzles,
        subsections,
        suppressedTagIds,
      };
}

// Puzzles that can't be solved (administrivia) don't count either way.
function groupProgress(puzzles: PuzzleType[]) {
  let unsolved = 0;
  let solved = 0;
  puzzles.forEach((puzzle) => {
    const solvedness = computeSolvedness(puzzle);
    if (solvedness === "unsolved") unsolved += 1;
    else if (solvedness === "solved") solved += 1;
  });
  return { unsolved, solved };
}

const noSuppressedTagIds: string[] = [];

export function buildPuzzleList({
  puzzles,
  deletedPuzzles,
  tags,
  bookmarked,
  matchesSearch,
  displayMode,
  showSolved,
  lockedDisplayMode,
  isOffsite,
  synonyms,
}: PuzzleListInput): PuzzleListContents {
  const tagsById = indexedById(tags);
  const sortWithinGroup: SortWithinGroup = (list, sharedTags) =>
    sortPuzzlesByRelevanceWithinPuzzleGroup(
      list,
      sharedTags,
      tagsById,
      isOffsite,
      synonyms,
    );

  const filterBySearch = (list: PuzzleType[]) =>
    matchesSearch ? list.filter(matchesSearch) : list;

  const passesFilters = (puzzle: PuzzleType) =>
    (showSolved || isUnsolved(puzzle)) &&
    (lockedDisplayMode === "all" ||
      (puzzle.locked ?? false) === (lockedDisplayMode === "locked"));

  const filterBySolvedAndLocked = (list: PuzzleType[]) => {
    const kept = list.filter(passesFilters);
    return kept.length === 0 ? list : kept;
  };

  const shown = filterBySolvedAndLocked(filterBySearch(puzzles));
  const fellBackToSolved = shown.length > 0 && !shown.some(passesFilters);

  const sections: PuzzleListSection[] = [
    {
      kind: "bookmarked",
      key: "bookmarked",
      puzzles: sortWithinGroup(
        shown.filter((puzzle) => bookmarked.has(puzzle._id)),
        [],
      ),
      subsections: [],
      suppressedTagIds: noSuppressedTagIds,
    },
  ];

  switch (displayMode) {
    case "group": {
      const shownIds = new Set(shown.map((puzzle) => puzzle._id));
      // We group and sort all puzzles first, and only filter afterward, so
      // that hiding some puzzles doesn't change how groups nest or the order
      // they appear in.
      sections.push(
        ...puzzleGroupsByRelevance(puzzles, tags, synonyms)
          .map((group) =>
            groupSection(group, shownIds, noSuppressedTagIds, sortWithinGroup),
          )
          .filter((section) => section !== undefined),
      );
      break;
    }
    case "unlock":
      sections.push({
        kind: "all",
        key: "all",
        puzzles: sortedBy(shown, (puzzle) => puzzle.createdAt),
        subsections: [],
        suppressedTagIds: noSuppressedTagIds,
      });
      break;
    default:
      displayMode satisfies never;
  }

  if (deletedPuzzles) {
    sections.push({
      kind: "deleted",
      key: "deleted",
      puzzles: sortWithinGroup(
        filterBySolvedAndLocked(filterBySearch(deletedPuzzles)),
        [],
      ),
      subsections: [],
      suppressedTagIds: noSuppressedTagIds,
    });
  }

  return {
    sections: sections.filter(
      (section) => section.puzzles.length > 0 || section.subsections.length > 0,
    ),
    shownCount: shown.length,
    totalCount: puzzles.length,
    fellBackToSolved,
    singleMatch: shown.length === 1 ? shown[0] : undefined,
  };
}
