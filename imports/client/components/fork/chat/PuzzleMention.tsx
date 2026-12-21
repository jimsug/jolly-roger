import { useTracker } from "meteor/react-meteor-data";
import { faPuzzlePiece } from "@fortawesome/free-solid-svg-icons/faPuzzlePiece";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import Puzzles from "../../../../lib/models/Puzzles";
import { computeSolvedness } from "../../../../lib/solvedness";
import { MentionSpan, PuzzleSpan } from "../../FancyEditor";

// A link to another puzzle in the hunt, looked up here so a change to any
// puzzle only re-renders the mentions of it rather than the whole chat. A
// puzzle the viewer can't see renders as a placeholder.
const PuzzleMention = ({ puzzleId }: { puzzleId: string }) => {
  const { t } = useTranslation();
  const puzzle = useTracker(() => Puzzles.findOne(puzzleId), [puzzleId]);
  if (!puzzle) {
    return (
      <MentionSpan $isSelf={false}>
        <FontAwesomeIcon icon={faPuzzlePiece} />{" "}
        {t("chat.unknownPuzzle", "unknown puzzle")}
      </MentionSpan>
    );
  }
  return (
    <PuzzleSpan $solvedness={computeSolvedness(puzzle)}>
      <FontAwesomeIcon icon={faPuzzlePiece} />{" "}
      <Link
        to={`/hunts/${puzzle.hunt}/puzzles/${puzzle._id}`}
        target="_blank"
        rel="noreferrer"
      >
        {puzzle.title}
      </Link>
    </PuzzleSpan>
  );
};

export default PuzzleMention;
