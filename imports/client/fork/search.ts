import type { GuessType } from "../../lib/models/Guesses";
import type { PuzzleType } from "../../lib/models/Puzzles";
import type { TagType } from "../../lib/models/Tags";
import { computeSolvedness } from "../../lib/solvedness";
import {
  canonicalTagName,
  TAG_SYNONYMS,
  type TagSynonymRule,
} from "../../lib/tagNames";
import { compilePuzzleMatcher } from "../search";

// The fork's search, layered on upstream's (../search.ts).

export interface PuzzleMatcherExtras {
  // More text to match against per puzzle, such as the names of the people
  // on it
  extraTerms?: (puzzle: PuzzleType) => string[];
  // The synonym table tags are read through (see useTagSynonyms)
  synonyms?: readonly TagSynonymRule[];
}

// Upstream's puzzle matcher, plus: tags match through the synonym table (a
// key and a tag name are both compared in their canonical form as well, so
// "loc:atrium" finds where:atrium and "where:atrium" an older loc:atrium),
// and a key can match any of the extra terms. Each key has to match some
// way, as upstream's do.
export function compileForkPuzzleMatcher(
  allTags: TagType[],
  searchKeys: string[],
  { extraTerms, synonyms = TAG_SYNONYMS }: PuzzleMatcherExtras = {},
): (p: PuzzleType) => boolean {
  const tagNames: Record<string, string[]> = {};
  allTags.forEach((t) => {
    tagNames[t._id] = [
      t.name.toLowerCase(),
      canonicalTagName(t.name, synonyms).toLowerCase(),
    ];
  });
  const keys = searchKeys.map((key) => ({
    upstream: compilePuzzleMatcher(allTags, [key]),
    lower: key.toLowerCase(),
    canonical: canonicalTagName(key, synonyms).toLowerCase(),
  }));
  return (puzzle) => {
    const extra = extraTerms?.(puzzle).map((term) => term.toLowerCase()) ?? [];
    return keys.every(
      ({ upstream, lower, canonical }) =>
        upstream(puzzle) ||
        puzzle.tags.some((tagId) =>
          tagNames[tagId]?.some(
            (tagName) => tagName.includes(lower) || tagName.includes(canonical),
          ),
        ) ||
        extra.some((term) => term.includes(lower)),
    );
  };
}

// The puzzles matching every space-separated key in searchString (all of
// them when there are no keys), as compileForkPuzzleMatcher matches them.
export function puzzlesMatchingSearchString(
  puzzles: PuzzleType[],
  allTags: TagType[],
  searchString: string,
  extras?: PuzzleMatcherExtras,
): PuzzleType[] {
  const searchKeys = searchString.split(" ").filter((key) => key.length > 0);
  if (searchKeys.length === 0) {
    // No search query, so no need to do fancy search computation
    return puzzles;
  }
  return puzzles.filter(compileForkPuzzleMatcher(allTags, searchKeys, extras));
}

// Drops solved puzzles unless they're to be shown. Items with no expected
// answer always stay, since they're generally pinned administrivia.
export function puzzlesMatchingSolvedFilter(
  puzzles: PuzzleType[],
  showSolved: boolean,
): PuzzleType[] {
  if (showSolved) {
    return puzzles;
  }
  return puzzles.filter((puzzle) => computeSolvedness(puzzle) !== "solved");
}

// Like upstream's compileGuessMatcher, but a key can match any part of the
// puzzle's title (so "ross" finds "Crossword"), and a guess on a puzzle that
// isn't loaded still matches on its text and submitter. Every key must
// appear in the guess, the puzzle title or the submitter's name.
export function compileForkGuessMatcher(
  puzzles: Map<string, PuzzleType>,
  displayNames: Map<string, string>,
  searchKeys: string[],
): (g: GuessType) => boolean {
  const lowerSearchKeys = searchKeys.map((key) => key.toLowerCase());
  return (guess) => {
    const title = puzzles.get(guess.puzzle)?.title.toLowerCase() ?? "";
    const guessText = guess.guess.toLowerCase();
    const submitterDisplayName = (
      displayNames.get(guess.createdBy) ?? ""
    ).toLowerCase();
    return lowerSearchKeys.every(
      (key) =>
        guessText.includes(key) ||
        title.includes(key) ||
        submitterDisplayName.includes(key),
    );
  };
}
