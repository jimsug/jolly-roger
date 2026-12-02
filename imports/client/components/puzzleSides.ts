import { useTracker } from "meteor/react-meteor-data";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Subscribers } from "../subscribers";

// A puzzle with a board as well as its sheet has two sides, and each person
// on the puzzle page is looking at one of them (see docs/puzzle-boards.md).
export type Side = "sheet" | "board";

export const otherSide = (side: Side): Side =>
  side === "sheet" ? "board" : "sheet";

// A side not on screen, once shown, is dropped this long after the switch
// away from it; one only preloaded (from a hover) is dropped sooner.
export const SIDE_SLEEP_MS = 5 * 60 * 1000;
export const SIDE_PRELOAD_MS = 60 * 1000;
// A board on screen in a tab that's been hidden this long is paused.
export const BOARD_PAUSE_MS = 5 * 60 * 1000;

// What the chat's faces need from the puzzle page around them, on a puzzle
// with a board. Undefined everywhere else, which leaves the faces as they
// were.
export interface PuzzleSides {
  // The puzzle's presence topic, whose subscriber rows carry each side
  topic: string;
  shown: Side;
  // Shows that side, following the person there when it's the board
  goTo: (user: string, side: Side) => void;
  // Starts loading a side about to be asked for
  preload: (side: Side) => void;
}

export const PuzzleSidesContext = createContext<PuzzleSides | undefined>(
  undefined,
);

// The side someone is on, as their tabs report it, on a puzzle with a board
export function usePersonSide(user: string | undefined): Side | undefined {
  const sides = useContext(PuzzleSidesContext);
  const topic = sides?.topic;
  return useTracker(
    () =>
      topic && user
        ? Subscribers.findOne({ name: topic, user })?.side
        : undefined,
    [topic, user],
  );
}

// Whether this tab has focus, counting focus inside one of its iframes
// (the window blurs, but the document still has focus). Changes only once
// they've held for a moment, so flicking between windows doesn't re-send
// presence each time.
export function useDocumentFocused(settleMs = 1500) {
  const [focused, setFocused] = useState(() => document.hasFocus());
  useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => setFocused(document.hasFocus()),
        settleMs,
      );
    };
    window.addEventListener("focus", check);
    window.addEventListener("blur", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("blur", check);
    };
  }, [settleMs]);
  return focused;
}

type Mount = { mounted: boolean; dropAt?: number };

// Which of a puzzle's two documents are loaded. The one shown always is
// (but see paused); the other is loaded when preloaded or once shown, and
// dropped SIDE_PRELOAD_MS or SIDE_SLEEP_MS later unless it's shown again.
// A board on screen in a tab hidden for BOARD_PAUSE_MS is paused (not
// loaded) until the tab is shown again. A sheet never is.
export function useSideMounts({
  hasBoard,
  shown,
  visible,
}: {
  hasBoard: boolean;
  shown: Side;
  visible: boolean;
}) {
  const [mounts, setMounts] = useState<Record<Side, Mount>>(() => ({
    sheet: { mounted: shown === "sheet" },
    board: { mounted: shown === "board" },
  }));

  useEffect(() => {
    const away = otherSide(shown);
    setMounts(
      (current) =>
        ({
          [shown]: { mounted: true },
          [away]: current[away].mounted
            ? { mounted: true, dropAt: Date.now() + SIDE_SLEEP_MS }
            : current[away],
        }) as Record<Side, Mount>,
    );
  }, [shown]);

  const preload = useCallback(
    (side: Side) => {
      if (!hasBoard) return;
      setMounts((current) => {
        const mount = current[side];
        if (mount.mounted && mount.dropAt === undefined) return current;
        const dropAt = Math.max(
          mount.dropAt ?? 0,
          Date.now() + SIDE_PRELOAD_MS,
        );
        return { ...current, [side]: { mounted: true, dropAt } };
      });
    },
    [hasBoard],
  );

  // Drops whatever is due, then waits for the next
  useEffect(() => {
    const due = (["sheet", "board"] as const)
      .map((side) => mounts[side].dropAt)
      .filter((at): at is number => at !== undefined);
    if (due.length === 0) return undefined;
    const timer = window.setTimeout(
      () =>
        setMounts((current) => {
          const now = Date.now();
          const next = { ...current };
          (["sheet", "board"] as const).forEach((side) => {
            const at = current[side].dropAt;
            if (at !== undefined && at <= now) {
              next[side] = { mounted: false };
            }
          });
          return next;
        }),
      Math.max(0, Math.min(...due) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [mounts]);

  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (visible) {
      setPaused(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setPaused(true), BOARD_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);
  const boardPaused = hasBoard && shown === "board" && paused;

  return {
    sheetMounted: mounts.sheet.mounted || !hasBoard,
    boardMounted: hasBoard && mounts.board.mounted && !boardPaused,
    boardPaused,
    preload,
  };
}
