import type { TFunction } from "i18next";
import Puzzles from "../../../lib/models/Puzzles";

// What a board comment is on, for its chat message: the board service knows
// the board's nodes, so a pin says only which card's puzzle it's on, if any,
// and anything else it's on is just on the board. Reads Minimongo, so call
// it inside a tracker.
export default function describeCommentTarget(
  cardPuzzle: string | undefined,
  t: TFunction,
): string {
  if (!cardPuzzle) return t("whiteboard.commentTarget.board", "the board");
  return (
    Puzzles.findOne(cardPuzzle)?.title ??
    t("whiteboard.commentTarget.puzzle", "a puzzle")
  );
}
