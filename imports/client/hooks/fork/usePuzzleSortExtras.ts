import { useMemo } from "react";
import type { PuzzleSortExtras } from "../../../lib/fork/puzzleSortExtras";
import useIsOffsite from "../useIsOffsite";
import useTagSynonyms from "../useTagSynonyms";

// What the fork passes to upstream's puzzle sorting as its last argument:
// whether you're hunting remotely (puzzles needing someone on site sink) and
// the tag synonym table
export default function usePuzzleSortExtras(): PuzzleSortExtras {
  const isOffsite = useIsOffsite();
  const synonyms = useTagSynonyms();
  return useMemo(() => ({ isOffsite, synonyms }), [isOffsite, synonyms]);
}
