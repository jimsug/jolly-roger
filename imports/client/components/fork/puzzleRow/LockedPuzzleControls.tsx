import { faLightbulb as faLightbulbRegular } from "@fortawesome/free-regular-svg-icons/faLightbulb";
import { faLightbulb as faLightbulbSolid } from "@fortawesome/free-solid-svg-icons/faLightbulb";
import { faUnlock } from "@fortawesome/free-solid-svg-icons/faUnlock";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { ComponentPropsWithRef, FC } from "react";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import styled, { useTheme } from "styled-components";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import usePuzzleInterest from "../../../hooks/usePuzzleInterest";
import PuzzleInterestPopover from "../../PuzzleInterestPopover";
import PuzzleUnlockModal from "../../PuzzleUnlockModal";
import { StyledButton } from "./styles";

// Like StyledButton, but allowed to grow for the interest count badge.
const InterestButton: FC<ComponentPropsWithRef<typeof Button>> = styled(Button)`
  && {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 24px;
    min-width: 24px;
    padding: 0 4px;
  }
`;

// A locked row's buttons, in place of the bookmark: the interest lightbulb
// with its score, and for operators the unlock button. The popover and modal
// they open portal out, so they add nothing to the button group.
const LockedPuzzleControls = ({
  puzzle,
  showEdit,
}: {
  puzzle: PuzzleType;
  showEdit: boolean;
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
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
  } = usePuzzleInterest(puzzle._id, true);

  return (
    <>
      <InterestButton
        ref={interestButtonRef}
        variant={myInterest ? "info" : theme.basicMode}
        onClick={toggleInterestPopover}
        title={
          myInterest
            ? `${t("puzzle.interest.update", "Update interest")}...`
            : `${t("puzzle.interest.register", "I'm interested")}...`
        }
      >
        <FontAwesomeIcon
          icon={myInterest ? faLightbulbSolid : faLightbulbRegular}
        />
        {interestScore > 0 && (
          <Badge bg="light" text="dark">
            {interestScore}
          </Badge>
        )}
      </InterestButton>
      {showEdit && (
        <StyledButton
          variant="danger"
          onClick={showUnlockModal}
          title={`${t("puzzle.unlock.title", "Unlock puzzle")}...`}
        >
          <FontAwesomeIcon icon={faUnlock} />
        </StyledButton>
      )}
      <PuzzleInterestPopover
        puzzleId={puzzle._id}
        lockedSummary={puzzle.lockedSummary}
        myInterest={myInterest}
        target={interestButtonRef.current}
        show={showInterestPopover}
        placement="right"
        onHide={hideInterestPopover}
      />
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
};

export default LockedPuzzleControls;
