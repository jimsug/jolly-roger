import {
  buildPuzzleList,
  type PuzzleListContents,
  type PuzzleListInput,
  type PuzzleListSection,
} from "../buildPuzzleList";
import type { PuzzleType } from "../models/Puzzles";
import { computeSolvedness } from "../solvedness";
import type { PuzzleSortExtras } from "./puzzleSortExtras";

export type LockedDisplayMode = "all" | "unlocked" | "locked";

// What the fork adds to upstream's puzzle list
export interface PuzzleListExtras extends PuzzleSortExtras {
  // Used in place of the input's matcher: the fork's also reads tags through
  // the synonym table and can match the names of who's on a puzzle
  matchesSearch: ((puzzle: PuzzleType) => boolean) | undefined;
  // "all" for hunts that don't allow locked puzzles
  lockedDisplayMode: LockedDisplayMode;
}

// How a whole group is doing, whatever the search and the solved and locked
// filters leave showing (#285). Puzzles that can't be solved (administrivia)
// don't count either way.
export type GroupProgress = { unsolved: number; solved: number };

export type ForkPuzzleListSection = PuzzleListSection & {
  // On tag sections
  progress?: GroupProgress;
  subsections: ForkPuzzleListSection[];
};

export interface ForkPuzzleListContents extends PuzzleListContents {
  sections: ForkPuzzleListSection[];
  // The solved filter hid every match, so the list shows all of them (with
  // the locked filter off; upstream's alert says so)
  fellBackToSolved: boolean;
  // The solved and locked filters together hid every match, so the list
  // shows all of them (with the locked filter on; the fork's alert says so)
  fellBackFiltered: boolean;
  // The only live puzzle shown, if there's just one
  singleMatch: PuzzleType | undefined;
}

// Items with no expected answer are always shown, since they're generally
// pinned administrivia.
function isUnsolved(puzzle: PuzzleType) {
  return computeSolvedness(puzzle) !== "solved";
}

function groupProgress(puzzles: PuzzleType[]): GroupProgress {
  let unsolved = 0;
  let solved = 0;
  puzzles.forEach((puzzle) => {
    const solvedness = computeSolvedness(puzzle);
    if (solvedness === "unsolved") unsolved += 1;
    else if (solvedness === "solved") solved += 1;
  });
  return { unsolved, solved };
}

// Upstream's buildPuzzleList with the fork's filters around it. The fork
// works out what's shown itself (search, then the solved and locked filters
// together, falling back to every match if they hide them all), hands
// upstream exactly that set to group and sort, and adds each group's
// progress and the lone match. The board's anchor puzzle is never listed.
export function buildForkPuzzleList(
  input: PuzzleListInput,
  extras: PuzzleListExtras,
): ForkPuzzleListContents {
  const { matchesSearch, lockedDisplayMode, ...sortExtras } = extras;
  const puzzles = input.puzzles.filter(
    (puzzle) => puzzle.kind !== "whiteboard",
  );

  const filterBySearch = (list: PuzzleType[]) =>
    matchesSearch ? list.filter(matchesSearch) : list;

  const passesFilters = (puzzle: PuzzleType) =>
    (input.showSolved || isUnsolved(puzzle)) &&
    (lockedDisplayMode === "all" ||
      (puzzle.locked ?? false) === (lockedDisplayMode === "locked"));

  const filterBySolvedAndLocked = (list: PuzzleType[]) => {
    const kept = list.filter(passesFilters);
    return kept.length === 0 ? list : kept;
  };

  const shown = filterBySolvedAndLocked(filterBySearch(puzzles));
  const shownDeleted = input.deletedPuzzles
    ? filterBySolvedAndLocked(filterBySearch(input.deletedPuzzles))
    : [];
  const fellBack = shown.length > 0 && !shown.some(passesFilters);
  const shownIds = new Set(
    [...shown, ...shownDeleted].map((puzzle) => puzzle._id),
  );

  const contents = buildPuzzleList({
    ...input,
    puzzles,
    matchesSearch: (puzzle) => shownIds.has(puzzle._id),
    showSolved: true,
    extras: sortExtras,
  });

  // A group is the puzzles holding its oldest tag, which is its key
  const withProgress = (section: PuzzleListSection): ForkPuzzleListSection => ({
    ...section,
    ...(section.kind === "tag"
      ? {
          progress: groupProgress(
            puzzles.filter((puzzle) => puzzle.tags.includes(section.key)),
          ),
        }
      : {}),
    subsections: section.subsections.map(withProgress),
  });

  return {
    ...contents,
    sections: contents.sections.map(withProgress),
    fellBackToSolved: fellBack && lockedDisplayMode === "all",
    fellBackFiltered: fellBack && lockedDisplayMode !== "all",
    singleMatch: shown.length === 1 ? shown[0] : undefined,
  };
}
