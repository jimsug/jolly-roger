import { faEye } from "@fortawesome/free-regular-svg-icons/faEye";
import { faPhone } from "@fortawesome/free-solid-svg-icons/faPhone";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useContext, useId } from "react";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Tooltip from "react-bootstrap/Tooltip";
import styled, { css } from "styled-components";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import { computeSolvedness } from "../../../../lib/solvedness";
import usePuzzleViewerUsers from "../../../hooks/usePuzzleViewerUsers";
import AvatarStack from "../../AvatarStack";
import {
  PuzzleViewersContext,
  ViewersShownContext,
} from "../puzzleList/context";
import { PuzzleColumn, wholeRowWhenNarrow } from "./styles";

// Stands in for the viewers column while the puzzle is locked (or for the
// activity column when viewers are hidden), at the same size, so the columns
// after it line up with the unlocked rows'.
const LockedSummaryColumn = styled(PuzzleColumn)<{ $viewersShown: boolean }>`
  ${({ $viewersShown }) =>
    $viewersShown
      ? css`
          flex: 3;
        `
      : css`
          width: 11rem;
        `}
  font-style: italic;
  font-size: 0.9rem;
  color: ${({ theme }) => theme.colors.secondary};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  ${wholeRowWhenNarrow}
`;

// Who is on the call and who is looking at the puzzle
const ViewersColumn = styled(PuzzleColumn)`
  flex: 3;
  cursor: default;
  ${wholeRowWhenNarrow}
`;

const ViewerRow = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 4px;
  line-height: normal;
`;

const ViewerTooltipLine = styled.div<{ $passive?: boolean }>`
  text-align: left;
  ${({ $passive }) =>
    $passive &&
    css`
      font-style: italic;
      opacity: 0.8;
    `}
`;

// Goes before a row's activity column: who is on the puzzle while viewers are
// shown, or a locked puzzle's summary. With viewers hidden the summary takes
// the activity column's place, so the row hides that column.
const ViewersOrLockedColumn = ({
  puzzle,
  locked,
}: {
  puzzle: PuzzleType;
  locked: boolean;
}) => {
  const tooltipId = useId();
  // From the list page (see withForkPuzzleList); elsewhere rows have none
  const showViewers = useContext(ViewersShownContext);
  const viewers = useContext(PuzzleViewersContext).byPuzzle?.[puzzle._id];

  // Display names and avatars come from the list page's subscriptions
  const { callers: callerUsers, viewers: viewerUsers } = usePuzzleViewerUsers(
    showViewers ? viewers : undefined,
  );

  if (locked) {
    return (
      <LockedSummaryColumn
        $viewersShown={showViewers}
        title={puzzle.lockedSummary}
      >
        {puzzle.lockedSummary}
      </LockedSummaryColumn>
    );
  }

  if (!showViewers) {
    return null;
  }

  const activeViewers = viewerUsers.filter((u) => !u.isPassive);
  const passiveViewers = viewerUsers.filter((u) => u.isPassive);
  const viewersTooltip = (
    <Tooltip id={`${tooltipId}-viewers`}>
      {callerUsers.length > 0 && (
        <ViewerTooltipLine>
          <FontAwesomeIcon icon={faPhone} />{" "}
          {callerUsers.map((u) => u.displayName).join(", ")}
        </ViewerTooltipLine>
      )}
      {activeViewers.length > 0 && (
        <ViewerTooltipLine>
          <FontAwesomeIcon icon={faEye} />{" "}
          {activeViewers.map((u) => u.displayName).join(", ")}
        </ViewerTooltipLine>
      )}
      {passiveViewers.length > 0 && (
        <ViewerTooltipLine $passive>
          {passiveViewers.map((u) => u.displayName).join(", ")}
        </ViewerTooltipLine>
      )}
    </Tooltip>
  );

  return (
    <ViewersColumn>
      {computeSolvedness(puzzle) === "unsolved" &&
        (callerUsers.length > 0 || viewerUsers.length > 0) && (
          <OverlayTrigger placement="left" overlay={viewersTooltip}>
            <div>
              {callerUsers.length > 0 && (
                <ViewerRow>
                  <FontAwesomeIcon icon={faPhone} />
                  <AvatarStack users={callerUsers} withTooltip={false} />
                </ViewerRow>
              )}
              {viewerUsers.length > 0 && (
                <ViewerRow>
                  <FontAwesomeIcon icon={faEye} />
                  <AvatarStack users={viewerUsers} withTooltip={false} />
                </ViewerRow>
              )}
            </div>
          </OverlayTrigger>
        )}
    </ViewersColumn>
  );
};

export default ViewersOrLockedColumn;
