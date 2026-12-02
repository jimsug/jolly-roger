import type { Meteor } from "meteor/meteor";
import { faDiagramProject } from "@fortawesome/free-solid-svg-icons/faDiagramProject";
import { faTable } from "@fortawesome/free-solid-svg-icons/faTable";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Button from "react-bootstrap/Button";
import ButtonGroup from "react-bootstrap/ButtonGroup";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type {
  BoardDocumentType,
  DocumentType,
} from "../../lib/models/Documents";
import DocumentDisplay, { DocumentMessage } from "./DocumentDisplay";
import type { Side } from "./puzzleSides";

const Layer = styled.div<{ $hidden: boolean }>`
  position: absolute;
  inset: 0;

  /* Not just out of sight: a hidden iframe can't take focus while it loads */
  display: ${({ $hidden }) => ($hidden ? "none" : "block")};
`;

// A puzzle's sheet and board, one on screen and the other loaded behind it
// or not at all (see useSideMounts). A board paused in a background tab says
// so in its place.
export const PuzzleDocumentLayers = ({
  sheet,
  board,
  shown,
  sheetMounted,
  boardMounted,
  boardPaused,
  selfUser,
}: {
  sheet: DocumentType;
  board: BoardDocumentType;
  shown: Side;
  sheetMounted: boolean;
  boardMounted: boolean;
  boardPaused: boolean;
  selfUser: Meteor.User;
}) => {
  const { t } = useTranslation();
  return (
    <>
      {sheetMounted && (
        <Layer $hidden={shown !== "sheet"}>
          <DocumentDisplay
            key={sheet._id}
            document={sheet}
            displayMode="embed"
            user={selfUser}
          />
        </Layer>
      )}
      {boardMounted && (
        <Layer $hidden={shown !== "board"}>
          <DocumentDisplay
            key={board._id}
            document={board}
            displayMode="embed"
            user={selfUser}
          />
        </Layer>
      )}
      {shown === "board" && boardPaused && (
        <DocumentMessage>
          {t(
            "puzzle.board.paused",
            "Paused while this tab is in the background. It picks up again when you come back.",
          )}
        </DocumentMessage>
      )}
    </>
  );
};

// The Sheet | Board switch above a puzzle with both. Each side says how many
// others are on it; hovering one starts loading it.
export const PuzzleSideSwitch = ({
  shown,
  sheetLabel,
  counts,
  onShow,
  onPreload,
}: {
  shown: Side;
  sheetLabel: string;
  counts: Record<Side, number>;
  onShow: (side: Side) => void;
  onPreload: (side: Side) => void;
}) => {
  const { t } = useTranslation();
  const sides: { side: Side; label: string; icon: typeof faTable }[] = [
    { side: "sheet", label: sheetLabel, icon: faTable },
    {
      side: "board",
      label: t("puzzle.board.title", "Board"),
      icon: faDiagramProject,
    },
  ];
  return (
    <ButtonGroup
      size="sm"
      aria-label={t("puzzle.board.switch", "Sheet or board")}
    >
      {sides.map(({ side, label, icon }) => (
        <Button
          key={side}
          variant={shown === side ? "secondary" : "outline-secondary"}
          aria-pressed={shown === side}
          onClick={() => onShow(side)}
          onMouseEnter={() => onPreload(side)}
          onFocus={() => onPreload(side)}
        >
          <FontAwesomeIcon icon={icon} /> {label}
          {counts[side] > 0 && ` · ${counts[side]}`}
        </Button>
      ))}
    </ButtonGroup>
  );
};
