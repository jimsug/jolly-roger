import type { RefObject } from "react";
import { createContext, useContext, useSyncExternalStore } from "react";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import type { PuzzleViewers } from "../../../../lib/puzzleViewers";
import type { TagSynonymRule } from "../../../../lib/tagNames";
import type { LockedDisplayMode } from "../../../hooks/persisted-state";
import type { PuzzleModalFormHandle } from "../../PuzzleModalForm";

// A value the list publishes after it renders, for the controls above it to
// read without the whole list rendering again.
export interface ResultStore<T> {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createResultStore<T>(initial: T): ResultStore<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (next !== value) {
        value = next;
        listeners.forEach((listener) => listener());
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// The fork's state for upstream's puzzle list page, provided once around
// PuzzleListView (see withForkPuzzleList) so it doesn't have to be threaded
// through upstream's components.
export interface ForkPuzzleListState {
  huntId: string;
  allowUnlockablePuzzles: boolean;
  lockedDisplayMode: LockedDisplayMode;
  setLockedDisplayMode: (mode: LockedDisplayMode) => void;
  viewersShown: boolean;
  setViewersShown: (shown: boolean) => void;
  isOffsite: boolean;
  tagSynonyms: readonly TagSynonymRule[];
  // The add form, as upstream's PuzzleListControls holds it, so the page can
  // open it too: from a group's header, or for the bookmarklet
  addModal: RefObject<RefObject<PuzzleModalFormHandle | null> | null>;
  // Set while the user can add puzzles from a group's header
  addPuzzleCallback: ((tagIds: string[]) => void) | undefined;
  // The list's lone live match, for Enter in the filter box
  singleMatch: ResultStore<PuzzleType | undefined>;
}

export const ForkPuzzleListContext = createContext<
  ForkPuzzleListState | undefined
>(undefined);

export function useForkPuzzleList(): ForkPuzzleListState | undefined {
  return useContext(ForkPuzzleListContext);
}

const noMatch = createResultStore<PuzzleType | undefined>(undefined);

export function useSingleMatch(): PuzzleType | undefined {
  const store = useForkPuzzleList()?.singleMatch ?? noMatch;
  return useSyncExternalStore(store.subscribe, store.get);
}

// Whether the puzzle rows show who's on each puzzle. Apart from the viewers
// themselves, which change far more often, so a row only renders again for
// this when the column is turned on or off.
export const ViewersShownContext = createContext(false);

export interface PuzzleViewersState {
  // By puzzle id, while the column is shown
  byPuzzle: Record<string, PuzzleViewers> | undefined;
  // The names of who's on a puzzle, for the filter box
  names: ((puzzle: PuzzleType) => string[]) | undefined;
}

export const PuzzleViewersContext = createContext<PuzzleViewersState>({
  byPuzzle: undefined,
  names: undefined,
});
