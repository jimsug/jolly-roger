import { faNoteSticky } from "@fortawesome/free-solid-svg-icons/faNoteSticky";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useContext, useId, useMemo } from "react";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import { HuntHasWhiteboardContext } from "../../board/ShowOnBoardLink";
import { RowBoardLink } from "./styles";

const PuzzleNoteIcon = styled.span`
  margin-left: 0.5rem;
`;

const NOTE_PREVIEW_LENGTH = 250;
const truncateNote = (text: string) =>
  text.length <= NOTE_PREVIEW_LENGTH
    ? text
    : `${text.slice(0, NOTE_PREVIEW_LENGTH)}…`;

// After a row's title: a link to the puzzle's card on the hunt's board, and
// a sticky-note icon previewing the notes posted from the puzzle's sheet.
const PuzzleTitleExtras = ({ puzzle }: { puzzle: PuzzleType }) => {
  const { t } = useTranslation();
  const huntHasWhiteboard = useContext(HuntHasWhiteboardContext);
  const tooltipId = useId();

  const noteLines = useMemo(() => {
    const note = puzzle.noteContent;
    if (!note) {
      return [];
    }
    const lines = [];
    if (note.flavor) {
      lines.push(
        <div key="flavor">
          <strong>{t("puzzle.notePreview.flavor", "Flavor")}:</strong>{" "}
          <em>{truncateNote(note.flavor)}</em>
        </div>,
      );
    }
    if (note.summary) {
      lines.push(
        <div key="summary">
          <strong>{t("puzzle.notePreview.summary", "Summary")}:</strong>{" "}
          {truncateNote(note.summary)}
        </div>,
      );
    }
    if (note.theories) {
      lines.push(
        <div key="theories">
          <strong>{t("puzzle.notePreview.theories", "Theories")}:</strong>{" "}
          <em>{truncateNote(note.theories)}</em>
        </div>,
      );
    }
    return lines;
  }, [puzzle.noteContent, t]);

  return (
    <>
      {huntHasWhiteboard && (
        <RowBoardLink huntId={puzzle.hunt} puzzleId={puzzle._id} />
      )}
      {noteLines.length > 0 && (
        <OverlayTrigger
          placement="top"
          overlay={<Tooltip id={`${tooltipId}-note`}>{noteLines}</Tooltip>}
        >
          <PuzzleNoteIcon>
            <FontAwesomeIcon icon={faNoteSticky} />
          </PuzzleNoteIcon>
        </OverlayTrigger>
      )}
    </>
  );
};

export default PuzzleTitleExtras;
