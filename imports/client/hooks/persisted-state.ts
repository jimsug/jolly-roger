import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import type { SetStateAction } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useEventListener, useLocalStorage } from "usehooks-ts";
import isAdmin from "../../lib/isAdmin";
import { listAssignedRolesForHunt } from "../../lib/permission_stubs";

export type AppThemeState = "dark" | "light" | "auto";
export const useAppThemeState = () => {
  return useLocalStorage<AppThemeState>("appTheme", "auto");
};

// The dragged width of the puzzle page's chat pane, shared across puzzles
export const usePersistedSidebarWidth = (defaultWidth: number) => {
  return useLocalStorage("persistentSidebarWidth", defaultWidth);
};

export type NotesPageViewMode = "list" | "table" | "fullwidth";
export const useNotesPageViewMode = () => {
  return useLocalStorage<NotesPageViewMode>("notesPageViewMode", "list");
};

export const useNotesPageShowSolved = () => {
  return useLocalStorage<boolean>("notesPageShowSolved", false);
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
  // Until they pick a mode, people who are operators only because the hunt
  // makes every member one start in Solver mode (#308). Assigned operators
  // and admins start in Deputy mode, as before.
  const hiddenByDefault = useTracker(() => {
    const user = Meteor.user();
    return (
      !isAdmin(user) &&
      !listAssignedRolesForHunt(user, { _id: huntId }).includes("operator")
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

const viewersShown = (state: PuzzleListState) =>
  state.showViewers ?? state.showSolvers !== "hide";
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

// None of the settings below are functions, so a function is an update.
function isUpdate<T>(update: SetStateAction<T>): update is (previous: T) => T {
  return typeof update === "function";
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// Tells the other hooks in this tab using a key about a new value, which
// "storage" events only do for other tabs. The value travels with the event
// so that it arrives even when storage wouldn't take it. The event's type is
// declared in types/window-events.d.ts.
const SAME_TAB_CHANGE = "jr:bestEffortStorage";

// Values this visit couldn't save, so that a hook mounted later starts from
// them rather than from what storage still has.
const unsaved = new Map<string, unknown>();

function readSetting<T>(key: string, fallback: T): T {
  return unsaved.has(key) ? (unsaved.get(key) as T) : readStored(key, fallback);
}

// Like useLocalStorage, but React state holds the value and saving it is best
// effort. useLocalStorage only takes a new value once it has written it, so
// with storage blocked or full a setting couldn't change at all; here it still
// changes for the visit. Values saved in other tabs come through as well.
function useBestEffortLocalStorage<T>(key: string, initialValue: T) {
  const [setting, setSetting] = useState(() => ({
    key,
    value: readSetting(key, initialValue),
    changed: false,
  }));
  let current = setting;
  if (setting.key !== key) {
    // Another key (another board's, say) starts from what's saved under it.
    current = { key, value: readSetting(key, initialValue), changed: false };
    setSetting(current);
  }

  useEffect(() => {
    if (!setting.changed) return;
    try {
      window.localStorage.setItem(setting.key, JSON.stringify(setting.value));
      unsaved.delete(setting.key);
    } catch {
      unsaved.set(setting.key, setting.value);
    }
    window.dispatchEvent(
      new CustomEvent(SAME_TAB_CHANGE, {
        detail: { key: setting.key, value: setting.value },
      }),
    );
  }, [setting]);

  useEventListener(SAME_TAB_CHANGE, (event) => {
    const change = event.detail;
    if (change.key !== key) return;
    // The hook that made the change already has it, so it doesn't render
    // again.
    setSetting((previous) =>
      previous.key === key && previous.value === change.value
        ? previous
        : { key, value: change.value as T, changed: false },
    );
  });

  useEventListener("storage", (event) => {
    if (event.key === key) {
      unsaved.delete(key);
      setSetting({ key, value: readStored(key, initialValue), changed: false });
    }
  });

  const setValue = useCallback((update: SetStateAction<T>) => {
    setSetting((previous) => ({
      key: previous.key,
      value: isUpdate(update) ? update(previous.value) : update,
      changed: true,
    }));
  }, []);

  return [current.value, setValue] as const;
}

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

const NO_SIDES: Record<string /* puzzleId */, "sheet" | "board"> = {};
// How many puzzles' choices are kept, newest last
const PUZZLE_SIDES_LIMIT = 200;

// Which side (sheet or board) this browser last showed for each puzzle with
// a board, so it opens there again. Undefined for a puzzle never switched.
export const usePuzzleShownSide = (puzzleId: string) => {
  const [all, setAll] = useBestEffortLocalStorage<
    Record<string, "sheet" | "board">
  >("puzzleSides", NO_SIDES);
  const saved = all?.[puzzleId];
  const side = saved === "sheet" || saved === "board" ? saved : undefined;
  const setSide = useCallback(
    (next: "sheet" | "board") =>
      setAll((previous) => {
        const entries = Object.entries(previous ?? {}).filter(
          ([id]) => id !== puzzleId,
        );
        entries.push([puzzleId, next]);
        return Object.fromEntries(entries.slice(-PUZZLE_SIDES_LIMIT));
      }),
    [setAll, puzzleId],
  );
  return [side, setSide] as const;
};
