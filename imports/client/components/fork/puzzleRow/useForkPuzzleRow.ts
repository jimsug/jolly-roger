import { useTracker } from "meteor/react-meteor-data";
import { useContext } from "react";
import { indexedById } from "../../../../lib/listUtils";
import Hunts from "../../../../lib/models/Hunts";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import type { TagType } from "../../../../lib/models/Tags";
import { puzzleStatusFromTags } from "../../../../lib/puzzleTagStatus";
import {
  isGroupTag,
  META_FOR_TAG_PREFIX,
  tagPrefixValue,
} from "../../../../lib/tagNames";
import useTagSynonyms from "../../../hooks/useTagSynonyms";
import { ViewersShownContext } from "../puzzleList/context";

// What the fork's parts of a puzzle list row need to know about it: whether
// it shows as locked, what its tags say about it, and which tag chips to
// leave out.
export default function useForkPuzzleRow(
  puzzle: PuzzleType,
  allTags: TagType[],
  suppressTags: string[] | undefined,
) {
  // A locked puzzle only renders as such while its hunt allows them, so
  // turning the hunt setting off turns these back into ordinary rows.
  const allowUnlockablePuzzles = useTracker(
    () => Hunts.findOne(puzzle.hunt)?.allowUnlockablePuzzles ?? false,
    [puzzle.hunt],
  );
  const renderAsLocked = (puzzle.locked ?? false) && allowUnlockablePuzzles;
  // With viewers hidden, a locked puzzle's summary takes the activity
  // column's place (see ViewersOrLockedColumn)
  const viewersShown = useContext(ViewersShownContext);
  const activityHidden = renderAsLocked && !viewersShown;

  const tagSynonyms = useTagSynonyms();
  const tagIndex = indexedById(allTags);
  const tagNames = new Set(
    puzzle.tags.map((tagId) => tagIndex.get(tagId)?.name),
  );

  // Some tags are shown as icons in their own columns rather than as chips.
  const status = puzzleStatusFromTags(tagNames, tagSynonyms);

  // Inside a group:X section the meta-for:X chip only repeats the heading.
  const suppressedMetaForNames = new Set(
    (suppressTags ?? [])
      .map((tagId) => tagIndex.get(tagId)?.name)
      .filter(
        (name): name is string =>
          name !== undefined && isGroupTag(name, tagSynonyms),
      )
      .map(
        (name) => `${META_FOR_TAG_PREFIX}${tagPrefixValue(name, tagSynonyms)}`,
      ),
  );

  // The row's tag chips, less those shown as status and any meta-for chip
  // that repeats its section's heading
  const filterTags = (tags: TagType[]) =>
    tags.filter(
      (tag) =>
        !status.shownAsStatus.has(tag.name) &&
        !suppressedMetaForNames.has(tag.name),
    );

  return {
    renderAsLocked,
    activityHidden,
    status,
    filterTags,
    // Spread onto the row: the stripes in forkPuzzleRowCss key off this
    divProps: { "data-locked": renderAsLocked || undefined },
  };
}
