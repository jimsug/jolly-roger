import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import type { SetStateAction } from "react";
import { useCallback, useMemo } from "react";
import { useLocalStorage } from "usehooks-ts";
import isAdmin from "../../lib/isAdmin";
import { listAllRolesForHunt } from "../../lib/permission_stubs";
import { useBestEffortLocalStorage } from "./fork/persistedState";

export type AppThemeState = "dark" | "light" | "auto";
export const useAppThemeState = () => {
  return useLocalStorage<AppThemeState>("appTheme", "auto");
};

export type OperatorActionsHiddenState = Record<string /* huntId */, boolean>;

export const useOperatorActionsHidden = () => {
  return useLocalStorage<OperatorActionsHiddenState>(
    "operatorActionsHidden",
    {},
  );
};

export const useOperatorActionsHiddenForHunt = (huntId: string) => {
  const [operatorActionsHidden, setOperatorActionsHidden] =
    useOperatorActionsHidden();
  // Until they pick a mode, people who may operate only because the hunt lets
  // every member start in Solver mode (#308). Assigned operators and admins
  // start in Deputy mode, as before.
  const hiddenByDefault = useTracker(() => {
    const user = Meteor.user();
    return (
      !isAdmin(user) &&
      !listAllRolesForHunt(user, { _id: huntId }).includes("operator")
    );
  }, [huntId]);
  return [
    operatorActionsHidden?.[huntId] ?? hiddenByDefault,
    useCallback(
      (update: SetStateAction<boolean>) => {
        setOperatorActionsHidden((prevHidden) => {
          const newHidden = {
            ...prevHidden,
            [huntId]:
              typeof update === "function"
                ? update(prevHidden?.[huntId] ?? hiddenByDefault)
                : update,
          };
          return newHidden;
        });
      },
      [setOperatorActionsHidden, huntId, hiddenByDefault],
    ),
  ] as const;
};

export type LockedDisplayMode = "all" | "unlocked" | "locked";

// An explicit per-hunt choice to show or hide pending guesses in the
// notification center. A hunt that's absent uses the default, which is to show
// them only if the user may operate the guess queue.
export type GuessQueueNotificationsState = Record<string /* huntId */, boolean>;
export const useGuessQueueNotifications = () => {
  return useLocalStorage<GuessQueueNotificationsState>(
    "guessQueueNotifications",
    {},
  );
};
export const useGuessQueueNotificationsForHunt = (huntId: string) => {
  const [guessQueueNotifications, setGuessQueueNotifications] =
    useGuessQueueNotifications();
  return [
    guessQueueNotifications?.[huntId],
    useCallback(
      (show: boolean) => {
        setGuessQueueNotifications((prev) => ({ ...prev, [huntId]: show }));
      },
      [setGuessQueueNotifications, huntId],
    ),
  ] as const;
};

export type PuzzleListState = {
  displayMode: "group" | "unlock";
  showSolved: boolean;
  // Only consulted in hunts that allow locked puzzles. State saved before
  // this field existed lacks it, so readers treat undefined as "all".
  lockedDisplayMode?: LockedDisplayMode;
  // Whether the list shows who is on each puzzle. State saved before this
  // field existed lacks it and may have showSolvers instead.
  showViewers?: boolean;
  // Superseded by showViewers. Anything but "hide" (including a retired
  // value) means shown.
  showSolvers?: string;
  collapseGroups: Record<string /* section key */, boolean>;
};

const defaultPuzzleListState = () => {
  return {
    displayMode: "group",
    showSolved: true,
    lockedDisplayMode: "all",
    showViewers: true,
    collapseGroups: {},
  } as PuzzleListState;
};

export const useHuntPuzzleListState = (huntId: string) => {
  const [puzzleListView, setPuzzleListView] = useLocalStorage<
    Record<string /* huntId */, PuzzleListState>
  >("puzzleListView", {});
  return [
    puzzleListView?.[huntId] ?? defaultPuzzleListState(),
    useCallback(
      (update: SetStateAction<PuzzleListState>) => {
        setPuzzleListView((prevView) => {
          const newView = {
            ...prevView,
            [huntId]:
              typeof update === "function"
                ? update(prevView?.[huntId] ?? defaultPuzzleListState())
                : update,
          };
          return newView;
        });
      },
      [setPuzzleListView, huntId],
    ),
  ] as const;
};

export const useHuntPuzzleListDisplayMode = (huntId: string) => {
  const [huntPuzzleListView, setHuntPuzzleListView] =
    useHuntPuzzleListState(huntId);
  return [
    huntPuzzleListView.displayMode,
    useCallback(
      (update: SetStateAction<"group" | "unlock">) => {
        setHuntPuzzleListView((prevView) => {
          const newView = {
            ...prevView,
            displayMode:
              typeof update === "function"
                ? update(prevView.displayMode)
                : update,
          };
          return newView;
        });
      },
      [setHuntPuzzleListView],
    ),
  ] as const;
};

export const useHuntPuzzleListShowSolved = (huntId: string) => {
  const [huntPuzzleListView, setHuntPuzzleListView] =
    useHuntPuzzleListState(huntId);
  return [
    huntPuzzleListView.showSolved,
    useCallback(
      (update: SetStateAction<boolean>) => {
        setHuntPuzzleListView((prevView) => {
          const newView = {
            ...prevView,
            showSolved:
              typeof update === "function"
                ? update(prevView.showSolved)
                : update,
          };
          return newView;
        });
      },
      [setHuntPuzzleListView],
    ),
  ] as const;
};

const viewersShown = (state: PuzzleListState) =>
  state.showViewers ?? state.showSolvers !== "hide";

export const useHuntPuzzleListLockedDisplayMode = (huntId: string) => {
  const [huntPuzzleListView, setHuntPuzzleListView] =
    useHuntPuzzleListState(huntId);
  return [
    huntPuzzleListView.lockedDisplayMode ?? "all",
    useCallback(
      (update: SetStateAction<LockedDisplayMode>) => {
        setHuntPuzzleListView((prevView) => {
          const newView = {
            ...prevView,
            lockedDisplayMode:
              typeof update === "function"
                ? update(prevView.lockedDisplayMode ?? "all")
                : update,
          };
          return newView;
        });
      },
      [setHuntPuzzleListView],
    ),
  ] as const;
};

export const useHuntPuzzleListShowViewers = (huntId: string) => {
  const [huntPuzzleListView, setHuntPuzzleListView] =
    useHuntPuzzleListState(huntId);
  return [
    viewersShown(huntPuzzleListView),
    useCallback(
      (update: SetStateAction<boolean>) => {
        setHuntPuzzleListView((prevView) => {
          const newView = {
            ...prevView,
            showViewers:
              typeof update === "function"
                ? update(viewersShown(prevView))
                : update,
          };
          return newView;
        });
      },
      [setHuntPuzzleListView],
    ),
  ] as const;
};

export const useHuntPuzzleListCollapseGroups = (huntId: string) => {
  const [huntPuzzleListView, setHuntPuzzleListView] =
    useHuntPuzzleListState(huntId);
  return [
    huntPuzzleListView.collapseGroups,
    useCallback(
      (update: SetStateAction<Record<string /* section key */, boolean>>) => {
        setHuntPuzzleListView((prevView) => {
          const newView = {
            ...prevView,
            collapseGroups:
              typeof update === "function"
                ? update(prevView.collapseGroups)
                : update,
          };
          return newView;
        });
      },
      [setHuntPuzzleListView],
    ),
  ] as const;
};

export const useAddPuzzleLastSelectedHuntId = () => {
  return useLocalStorage<string | undefined>(
    "addPuzzleLastSelectedHuntId",
    undefined,
  );
};

const ADD_PUZZLE_RECENT_TAGS_LIMIT = 10;

const NO_RECENT_TAGS: Record<string /* huntId */, string[]> = {};

const savedHuntTags = (saved: unknown): string[] =>
  Array.isArray(saved)
    ? saved.filter((name): name is string => typeof name === "string")
    : [];

// The tags this browser last used on puzzles in each hunt, newest first, for
// the puzzle form to offer again. Adding tags moves them to the front.
export const useAddPuzzleHuntRecentTags = (huntId?: string) => {
  const [allRecentTags, setAllRecentTags] = useBestEffortLocalStorage<
    Record<string /* huntId */, string[]>
  >("huntRecentTags", NO_RECENT_TAGS);

  const savedForHunt = huntId ? allRecentTags?.[huntId] : undefined;
  const recentTags = useMemo(() => savedHuntTags(savedForHunt), [savedForHunt]);

  const addPuzzleHuntRecentTags = useCallback(
    (newTags: string[]) => {
      if (!huntId || newTags.length === 0) return;
      setAllRecentTags((prev) => {
        const tags = [...new Set(newTags)];
        const prevHuntTags = savedHuntTags(prev?.[huntId]);
        const combined = [
          ...tags,
          ...prevHuntTags.filter((t) => !tags.includes(t)),
        ].slice(0, ADD_PUZZLE_RECENT_TAGS_LIMIT);
        return {
          ...prev,
          [huntId]: combined,
        };
      });
    },
    [setAllRecentTags, huntId],
  );

  return [recentTags, addPuzzleHuntRecentTags] as const;
};
