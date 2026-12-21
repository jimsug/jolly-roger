import type { RefObject } from "react";
import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import { findPuzzleForUrl } from "../../../../lib/puzzleUrl";
import type { PuzzleModalFormHandle } from "../../PuzzleModalForm";

// The bookmarklet on the More page opens the puzzle list with the title and
// URL of the hunt page it was clicked on: go to the puzzle if it's already
// known, otherwise offer to add it.
export default function useBookmarkletAddPuzzle(
  huntId: string,
  allPuzzles: PuzzleType[],
  addModal: RefObject<RefObject<PuzzleModalFormHandle | null> | null>,
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const bookmarkletUrl = searchParams.get("url");
  const bookmarkletTitle = searchParams.get("title");
  // Read through a ref so that only a new bookmarklet visit runs the effect,
  // not every change to the puzzles
  const allPuzzlesRef = useRef(allPuzzles);
  useEffect(() => {
    allPuzzlesRef.current = allPuzzles;
  }, [allPuzzles]);
  useEffect(() => {
    if (!bookmarkletUrl) {
      return;
    }
    const existing = findPuzzleForUrl(allPuzzlesRef.current, bookmarkletUrl);
    if (existing) {
      void navigate(`/hunts/${huntId}/puzzles/${existing._id}`, {
        replace: true,
      });
      return;
    }
    // Only operators have the add form; for anyone else the list just loads
    const form = addModal.current?.current;
    if (form) {
      form.reset();
      form.show({
        title: bookmarkletTitle ?? "",
        url: bookmarkletUrl,
      });
    }
    setSearchParams(
      (prev) => {
        const u = new URLSearchParams(prev);
        u.delete("url");
        u.delete("title");
        return u;
      },
      { replace: true },
    );
  }, [
    addModal,
    bookmarkletTitle,
    bookmarkletUrl,
    huntId,
    navigate,
    setSearchParams,
  ]);
}
