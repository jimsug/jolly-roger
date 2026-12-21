import type { SetStateAction } from "react";
import { useCallback, useEffect, useState } from "react";
import { useEventListener, useLocalStorage } from "usehooks-ts";

// The fork's own settings kept in this browser. Upstream's stay in
// ../persisted-state, as do the puzzle list's two, which sit on upstream's
// list state.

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
export function useBestEffortLocalStorage<T>(key: string, initialValue: T) {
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
