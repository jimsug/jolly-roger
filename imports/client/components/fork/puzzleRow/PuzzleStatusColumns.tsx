import { faAngleDoubleUp } from "@fortawesome/free-solid-svg-icons/faAngleDoubleUp";
import { faAngleDown } from "@fortawesome/free-solid-svg-icons/faAngleDown";
import { faStar } from "@fortawesome/free-solid-svg-icons/faStar";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useId } from "react";
import Badge from "react-bootstrap/Badge";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { PuzzleTagStatus } from "../../../../lib/puzzleTagStatus";
import { PuzzleColumn, wholeRowWhenNarrow } from "./styles";

// Priority and stuck status, shown as icons instead of tag chips.
const PuzzleStatusColumn = styled(PuzzleColumn)`
  flex: 1;
  ${wholeRowWhenNarrow}
`;

const PriorityHighIcon = styled(FontAwesomeIcon)`
  color: ${({ theme }) => theme.colors.priorityHighIcon};
`;

// Meta/metameta status, shown as a badge instead of tag chips.
const PuzzleMetaColumn = styled(PuzzleColumn)`
  flex: 1.5;
  font-size: 1.1rem;
  ${wholeRowWhenNarrow}
`;

const MetaBadge = styled(Badge)`
  display: inline-flex;
  align-items: center;
  gap: 0.25em;
`;

// The status and meta columns that follow a row's title
const PuzzleStatusColumns = ({ status }: { status: PuzzleTagStatus }) => {
  const { t } = useTranslation();
  const tooltipId = useId();

  let statusIcon;
  let statusText;
  if (status.priority === "high") {
    statusIcon = <PriorityHighIcon icon={faAngleDoubleUp} />;
    statusText = t("puzzleList.highPriority", "High priority");
  } else if (status.priority === "low") {
    statusIcon = <FontAwesomeIcon icon={faAngleDown} />;
    statusText = t("puzzleList.lowPriority", "Low priority");
  }

  return (
    <>
      <PuzzleStatusColumn>
        {statusIcon && (
          <OverlayTrigger
            placement="top"
            overlay={
              <Tooltip id={`${tooltipId}-priority`}>{statusText}</Tooltip>
            }
          >
            <span>{statusIcon}</span>
          </OverlayTrigger>
        )}
        {status.stuck && (
          <OverlayTrigger
            placement="top"
            overlay={
              <Tooltip id={`${tooltipId}-stuck`}>
                {t("puzzleList.stuck", "Stuck")}
              </Tooltip>
            }
          >
            <span>🤷</span>
          </OverlayTrigger>
        )}
      </PuzzleStatusColumn>
      <PuzzleMetaColumn>
        {status.meta && (
          <MetaBadge pill bg="warning" text="dark">
            <FontAwesomeIcon icon={faStar} />
            {status.meta === "metameta"
              ? t("puzzleList.metameta", "Metameta")
              : t("puzzleList.meta", "Meta")}
          </MetaBadge>
        )}
      </PuzzleMetaColumn>
    </>
  );
};

export default PuzzleStatusColumns;
