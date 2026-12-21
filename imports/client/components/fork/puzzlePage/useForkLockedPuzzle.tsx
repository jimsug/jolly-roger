import { useTracker } from "meteor/react-meteor-data";
import { faLightbulb as faLightbulbRegular } from "@fortawesome/free-regular-svg-icons/faLightbulb";
import { faLightbulb as faLightbulbSolid } from "@fortawesome/free-solid-svg-icons/faLightbulb";
import { faUnlock } from "@fortawesome/free-solid-svg-icons/faUnlock";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import Hunts from "../../../../lib/models/Hunts";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import puzzleInterestsForHunt from "../../../../lib/publications/puzzleInterestsForHunt";
import usePuzzleInterest from "../../../hooks/usePuzzleInterest";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";
import PuzzleInterestPopover from "../../PuzzleInterestPopover";
import PuzzleUnlockModal from "../../PuzzleUnlockModal";

// A locked puzzle (where the hunt allows them) takes interest votes instead
// of guesses: the vote button and its popover, Unlock for those who may edit
// puzzles, and the locked summary for a row of its own.
export default function useForkLockedPuzzle(
  puzzle: PuzzleType,
  canUpdate: boolean,
) {
  const { t } = useTranslation();
  const huntId = puzzle.hunt;
  const puzzleId = puzzle._id;
  const allowUnlockablePuzzles = useTracker(
    () => Hunts.findOne(huntId)?.allowUnlockablePuzzles ?? false,
    [huntId],
  );
  const renderAsLocked = (puzzle.locked ?? false) && allowUnlockablePuzzles;
  // The interest in it; fine for it to trickle in
  useTypedSubscribe(renderAsLocked ? puzzleInterestsForHunt : undefined, {
    huntId,
    puzzleId,
  });
  const {
    interests,
    myInterest,
    interestScore,
    showInterestPopover,
    interestButtonRef,
    toggleInterestPopover,
    hideInterestPopover,
    renderUnlockModal,
    unlockModalRef,
    showUnlockModal,
  } = usePuzzleInterest(puzzleId, renderAsLocked);

  if (!renderAsLocked) {
    return { actions: undefined, summary: undefined };
  }

  const actions = (
    <>
      <Button
        ref={interestButtonRef}
        variant="info"
        size="sm"
        onClick={toggleInterestPopover}
      >
        <FontAwesomeIcon
          icon={myInterest ? faLightbulbSolid : faLightbulbRegular}
        />{" "}
        {myInterest
          ? t("puzzle.interest.update", "Update interest")
          : t("puzzle.interest.register", "I'm interested")}
        {interestScore > 0 && (
          <>
            {" "}
            <Badge bg="light" text="dark">
              {interestScore}
            </Badge>
          </>
        )}
      </Button>
      <PuzzleInterestPopover
        puzzleId={puzzleId}
        lockedSummary={puzzle.lockedSummary}
        myInterest={myInterest}
        target={interestButtonRef.current}
        show={showInterestPopover}
        placement="bottom"
        onHide={hideInterestPopover}
      />
      {canUpdate && (
        <Button variant="danger" size="sm" onClick={showUnlockModal}>
          <FontAwesomeIcon icon={faUnlock} />{" "}
          {t("puzzle.unlock.button", "Unlock")}
        </Button>
      )}
      {renderUnlockModal && (
        <PuzzleUnlockModal
          ref={unlockModalRef}
          puzzle={puzzle}
          interests={interests}
          showOnMount
        />
      )}
    </>
  );

  const summary = puzzle.lockedSummary ? (
    <>
      {/* A margin, since the flex row drops a plain space */}
      <strong className="me-1">
        {t("puzzle.locked.summaryLabel", "Locked puzzle")}:
      </strong>
      {puzzle.lockedSummary}
    </>
  ) : undefined;

  return { actions, summary };
}
