import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import Flags from "../../../../Flags";
import Documents from "../../../../lib/models/Documents";
import { focusBoardComment, followOnBoard } from "../../../boardFrame";
import { usePuzzleShownSide } from "../../../hooks/fork/persistedState";
import useDocumentVisible from "../../../hooks/useDocumentVisible";
import { useMeteorUserId } from "../../../hooks/useMeteorUser";
import { Subscribers } from "../../../subscribers";
import type { BoardFocus } from "../../board/BoardFocusContext";
import BoardFocusContext from "../../board/BoardFocusContext";
import type { PuzzleSides, Side } from "../../puzzleSides";
import { useDocumentFocused, useSideMounts } from "../../puzzleSides";

// How many others are on each side of a puzzle with both
function countSides(topic: string, selfUserId: string) {
  const counts = { sheet: 0, board: 0 };
  Subscribers.find({
    name: topic,
    visible: true,
    user: { $ne: selfUserId },
  }).forEach((s) => {
    if (s.side) counts[s.side] += 1;
  });
  return counts;
}

// A puzzle's sheet and, when it has one, its board (see
// docs/puzzle-boards.md): which side shows, who is on each, what the page
// tells subscribers.inc, and how showing a comment from chat gets to the
// board.
export default function usePuzzleBoardSides({
  puzzleId,
  subscribersTopic,
  subscribersLoading,
  puzzleDataLoading,
  isDesktop,
  showContent,
}: {
  puzzleId: string;
  subscribersTopic: string;
  subscribersLoading: () => boolean;
  puzzleDataLoading: boolean;
  isDesktop: boolean;
  // Brings the content (the board) back into view on a narrow screen
  showContent: () => void;
}) {
  const selfUserId = useMeteorUserId();
  const visible = useDocumentVisible();
  const focused = useDocumentFocused();
  const outerBoardFocus = useContext(BoardFocusContext);

  // Sorted by when they were made, so the "first" document (the sheet)
  // always has consistent meaning. A puzzle's board, when it has one, is
  // the other side.
  const documents = useTracker(
    () =>
      puzzleDataLoading
        ? []
        : Documents.find(
            { puzzle: puzzleId },
            { sort: { createdAt: 1 } },
          ).fetch(),
    [puzzleDataLoading, puzzleId],
  );
  const boardOff = useTracker(() => Flags.active("disable.board"), []);
  const sheetDocument = documents.find((d) => d.provider !== "board");
  const boardDocument = boardOff
    ? undefined
    : documents.flatMap((d) => (d.provider === "board" ? [d] : []))[0];
  const bothSides = !!sheetDocument && !!boardDocument;

  // Which side shows: what the address asks for (?doc=), else this
  // browser's last choice, else wherever more people were when it first
  // loaded, else the sheet
  const [searchParams, setSearchParams] = useSearchParams();
  const docParam = searchParams.get("doc");
  const [savedSide, saveSide] = usePuzzleShownSide(puzzleId);
  const [busierSide, setBusierSide] = useState<{
    puzzleId: string;
    side: Side;
  }>();
  useEffect(() => {
    if (!bothSides || savedSide || busierSide?.puzzleId === puzzleId) return;
    if (subscribersLoading()) return;
    const counts = countSides(subscribersTopic, selfUserId);
    setBusierSide({
      puzzleId,
      side: counts.board > counts.sheet ? "board" : "sheet",
    });
  }, [
    bothSides,
    savedSide,
    busierSide,
    puzzleId,
    subscribersLoading,
    subscribersTopic,
    selfUserId,
  ]);
  let shown: Side = boardDocument && !sheetDocument ? "board" : "sheet";
  if (bothSides) {
    if (docParam === "board" || docParam === "sheet") {
      shown = docParam;
    } else if (savedSide) {
      shown = savedSide;
    } else if (busierSide?.puzzleId === puzzleId) {
      shown = busierSide.side;
    }
  }
  const showSide = useCallback(
    (side: Side) => {
      saveSide(side);
      if (searchParams.has("doc")) {
        setSearchParams(
          (params) => {
            params.delete("doc");
            return params;
          },
          { replace: true },
        );
      }
    },
    [saveSide, searchParams, setSearchParams],
  );
  const mounts = useSideMounts({ hasBoard: bothSides, shown, visible });

  const sideCounts = useTracker(
    () =>
      bothSides
        ? countSides(subscribersTopic, selfUserId)
        : { sheet: 0, board: 0 },
    [bothSides, subscribersTopic, selfUserId],
  );

  const goTo = useCallback(
    (user: string, side: Side) => {
      showSide(side);
      showContent();
      if (side === "board") followOnBoard(user);
    },
    [showSide, showContent],
  );
  const { preload } = mounts;
  const puzzleSides = useMemo<PuzzleSides | undefined>(
    () =>
      bothSides ? { topic: subscribersTopic, shown, goTo, preload } : undefined,
    [bothSides, subscribersTopic, shown, goTo, preload],
  );

  // Showing a comment from chat switches to the board: on a narrow screen,
  // to the board's pane, and on a puzzle with a board, to its side.
  const boardFocus = useMemo<BoardFocus | undefined>(() => {
    if (outerBoardFocus) {
      return {
        focusComment: (threadId) => {
          showContent();
          outerBoardFocus.focusComment(threadId);
        },
      };
    }
    if (!boardDocument) return undefined;
    return {
      focusComment: (threadId) => {
        if (bothSides) showSide("board");
        showContent();
        focusBoardComment(threadId);
      },
    };
  }, [outerBoardFocus, boardDocument, bothSides, showSide, showContent]);

  return {
    sheetDocument,
    boardDocument,
    bothSides,
    shown,
    showSide,
    sideCounts,
    mounts,
    puzzleSides,
    boardFocus,
    // The page's document: the side shown, but on a narrow screen (where the
    // board has a pane of its own) the sheet, which is offered as a link
    document: isDesktop
      ? shown === "board"
        ? boardDocument
        : sheetDocument
      : sheetDocument,
    // What the page tells subscribers.inc: whether the tab is actually
    // visible (which the viewer list's status dots go on), and on a puzzle
    // with a board, which side it shows and whether it has focus
    subscriberArgs: {
      visible,
      ...(bothSides ? { side: shown, focused } : {}),
    },
  };
}
