import type { PuzzleType } from "../models/Puzzles";
import type { TagType } from "../models/Tags";
import {
  canonicalTagName,
  TAG_SYNONYMS,
  type TagSynonymRule,
} from "../tagNames";

// What the fork adds to upstream's puzzle sorting and grouping
// (puzzle-sort-and-group.ts), passed through as one optional object so
// upstream's signatures stay as they are.
export interface PuzzleSortExtras {
  // Whether the user is hunting remotely, so that puzzles needing someone on
  // site sink within their group
  isOffsite?: boolean;
  // The synonym table tags are read through (see useTagSynonyms)
  synonyms?: readonly TagSynonymRule[];
}

export function sortSynonyms(
  extras: PuzzleSortExtras | undefined,
): readonly TagSynonymRule[] {
  return extras?.synonyms ?? TAG_SYNONYMS;
}

// Puzzles that can only be worked on in person, which sink to the bottom of
// their group for people hunting remotely (by canonical name, so
// loc:campus counts too).
const ONSITE_ONLY_TAGS = new Set(["where:campus", "where:mit"]);

// Where a puzzle starts before upstream's interestingness promotes it: below
// the rest of its group if nobody should be looking at it right now (a
// priority:low puzzle, or an on-site-only one for a remote hunter). Metas and
// administrivia still float, as upstream's scores are lower.
export function puzzleSinkScore(
  puzzle: PuzzleType,
  indexedTags: Map<string, TagType>,
  extras: PuzzleSortExtras | undefined,
): number {
  const synonyms = sortSynonyms(extras);
  let score = 0;
  puzzle.tags.forEach((tagId) => {
    const tag = indexedTags.get(tagId);
    if (!tag) {
      return;
    }
    if (
      extras?.isOffsite &&
      ONSITE_ONLY_TAGS.has(canonicalTagName(tag.name, synonyms))
    ) {
      score = Math.max(2, score);
    } else if (tag.name === "priority:low") {
      score = Math.max(1, score);
    }
  });
  return score;
}
