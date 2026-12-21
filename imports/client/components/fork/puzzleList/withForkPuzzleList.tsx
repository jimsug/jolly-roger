import { useTracker } from "meteor/react-meteor-data";
import type { ComponentType, RefObject } from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import Hunts from "../../../../lib/models/Hunts";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import {
  useHuntPuzzleListLockedDisplayMode,
  useHuntPuzzleListShowViewers,
  useOperatorActionsHiddenForHunt,
} from "../../../hooks/persisted-state";
import useIsOffsite from "../../../hooks/useIsOffsite";
import usePuzzleViewers from "../../../hooks/usePuzzleViewers";
import useTagSynonyms from "../../../hooks/useTagSynonyms";
import indexedDisplayNames from "../../../indexedDisplayNames";
import {
  HuntHasWhiteboardContext,
  useHuntHasWhiteboard,
} from "../../board/ShowOnBoardLink";
import type { PuzzleModalFormHandle } from "../../PuzzleModalForm";
import {
  createResultStore,
  ForkPuzzleListContext,
  type ForkPuzzleListState,
  PuzzleViewersContext,
  type PuzzleViewersState,
  ViewersShownContext,
} from "./context";

// Wraps upstream's PuzzleListView in the fork's state for the list: the
// locked filter, the viewers column, the add form's handle and so on, read
// by the fork's parts of the controls, the sections and the rows.
export default function withForkPuzzleList<
  P extends { huntId: string; canUpdate: boolean },
>(PuzzleListView: ComponentType<P>) {
  const ForkPuzzleListView = (props: P) => {
    const { huntId, canUpdate } = props;

    const allowUnlockablePuzzles = useTracker(
      () => Hunts.findOne(huntId)?.allowUnlockablePuzzles ?? false,
      [huntId],
    );
    const [lockedDisplayMode, setLockedDisplayMode] =
      useHuntPuzzleListLockedDisplayMode(huntId);
    const [viewersShown, setViewersShown] =
      useHuntPuzzleListShowViewers(huntId);
    const [operatorActionsHidden] = useOperatorActionsHiddenForHunt(huntId);
    // Puzzles that need someone on site sink for remote hunters
    const isOffsite = useIsOffsite();
    const tagSynonyms = useTagSynonyms();
    const huntHasWhiteboard = useHuntHasWhiteboard(huntId);

    // Who is on each puzzle, while the column is shown. The puzzle rows read
    // the users themselves from the display name and avatar subscriptions
    // this makes.
    const viewersByPuzzle = usePuzzleViewers(huntId, viewersShown);
    const displayNames = useTracker(
      () => (viewersShown ? indexedDisplayNames() : new Map<string, string>()),
      [viewersShown],
    );
    // Lets the filter box find puzzles by who is on them
    const viewerNames = useMemo(() => {
      if (!viewersByPuzzle) {
        return undefined;
      }
      return (puzzle: PuzzleType) => {
        const viewers = viewersByPuzzle[puzzle._id];
        if (!viewers) {
          return [];
        }
        return [
          ...viewers.rtcViewers,
          ...viewers.activeViewers,
          ...viewers.passiveViewers,
        ].flatMap((userId) => displayNames.get(userId) ?? []);
      };
    }, [viewersByPuzzle, displayNames]);

    const addModal = useRef<RefObject<PuzzleModalFormHandle | null> | null>(
      null,
    );
    const showAddModalWithTags = useCallback((tagIds: string[]) => {
      addModal.current?.current?.show({ tagIds });
    }, []);
    const addPuzzleCallback =
      canUpdate && !operatorActionsHidden ? showAddModalWithTags : undefined;

    const [singleMatch] = useState(() =>
      createResultStore<PuzzleType | undefined>(undefined),
    );

    const state = useMemo<ForkPuzzleListState>(
      () => ({
        huntId,
        allowUnlockablePuzzles,
        lockedDisplayMode,
        setLockedDisplayMode,
        viewersShown,
        setViewersShown,
        isOffsite,
        tagSynonyms,
        addModal,
        addPuzzleCallback,
        singleMatch,
      }),
      [
        huntId,
        allowUnlockablePuzzles,
        lockedDisplayMode,
        setLockedDisplayMode,
        viewersShown,
        setViewersShown,
        isOffsite,
        tagSynonyms,
        addPuzzleCallback,
        singleMatch,
      ],
    );
    const viewers = useMemo<PuzzleViewersState>(
      () => ({ byPuzzle: viewersByPuzzle, names: viewerNames }),
      [viewersByPuzzle, viewerNames],
    );

    return (
      <HuntHasWhiteboardContext value={huntHasWhiteboard}>
        <ForkPuzzleListContext value={state}>
          <ViewersShownContext value={viewersShown}>
            <PuzzleViewersContext value={viewers}>
              <PuzzleListView {...props} />
            </PuzzleViewersContext>
          </ViewersShownContext>
        </ForkPuzzleListContext>
      </HuntHasWhiteboardContext>
    );
  };
  return ForkPuzzleListView;
}
