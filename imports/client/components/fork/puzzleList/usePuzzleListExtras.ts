import { useCallback, useContext, useEffect, useMemo } from "react";
import type { PuzzleListInput } from "../../../../lib/buildPuzzleList";
import {
  buildForkPuzzleList,
  type ForkPuzzleListContents,
} from "../../../../lib/fork/forkPuzzleList";
import type { TagType } from "../../../../lib/models/Tags";
import { compileForkPuzzleMatcher } from "../../../fork/search";
import { ForkPuzzleListContext, PuzzleViewersContext } from "./context";

function useListState() {
  const state = useContext(ForkPuzzleListContext);
  if (!state) {
    throw new Error("The puzzle list needs withForkPuzzleList around it");
  }
  return state;
}

// The fork's side of upstream's PuzzleListView: its own search (synonyms and
// viewer names) and filters around upstream's buildPuzzleList.
export function usePuzzleListExtras({
  allTags,
  searchString,
}: {
  allTags: TagType[];
  // The deferred one the list is built from
  searchString: string;
}) {
  const { allowUnlockablePuzzles, lockedDisplayMode, isOffsite, tagSynonyms } =
    useListState();
  const { names: viewerNames } = useContext(PuzzleViewersContext);

  const matchesSearch = useMemo(() => {
    const searchKeys = searchString.split(" ").filter((key) => key.length > 0);
    return searchKeys.length > 0
      ? compileForkPuzzleMatcher(allTags, searchKeys, {
          extraTerms: viewerNames,
          synonyms: tagSynonyms,
        })
      : undefined;
  }, [searchString, allTags, viewerNames, tagSynonyms]);

  // The locked filter only applies in hunts that allow locked puzzles
  const lockedFilter = allowUnlockablePuzzles ? lockedDisplayMode : "all";

  const buildPuzzleList = useCallback(
    (input: PuzzleListInput) =>
      buildForkPuzzleList(input, {
        matchesSearch,
        lockedDisplayMode: lockedFilter,
        isOffsite,
        synonyms: tagSynonyms,
      }),
    [matchesSearch, lockedFilter, isOffsite, tagSynonyms],
  );

  return { buildPuzzleList };
}

// Hands what the list found to the controls above it
export function usePuzzleListResult(list: ForkPuzzleListContents) {
  const { singleMatch } = useListState();
  useEffect(() => {
    singleMatch.set(list.singleMatch);
  }, [singleMatch, list.singleMatch]);
}
