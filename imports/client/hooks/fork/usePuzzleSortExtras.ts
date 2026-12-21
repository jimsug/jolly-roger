import { useMemo } from "react";
import useIsOffsite from "../useIsOffsite";
import useTagSynonyms from "../useTagSynonyms";

// What the fork's sortPuzzlesByRelevanceWithinPuzzleGroup takes after
// upstream's arguments: whether you're hunting remotely (puzzles needing
// someone on site sink) and the tag synonym table. Spread into the call.
export default function usePuzzleSortExtras() {
  const isOffsite = useIsOffsite();
  const tagSynonyms = useTagSynonyms();
  return useMemo(
    () => [isOffsite, tagSynonyms] as const,
    [isOffsite, tagSynonyms],
  );
}
