import type { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { faCopy } from "@fortawesome/free-solid-svg-icons/faCopy";
import { faDiagramProject } from "@fortawesome/free-solid-svg-icons/faDiagramProject";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useCallback, useState } from "react";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import Flags from "../../../../Flags";
import { userMayWritePuzzlesForHunt } from "../../../../lib/fork/permissions";
import type {
  DocumentType,
  GoogleDocumentType,
} from "../../../../lib/models/Documents";
import Hunts from "../../../../lib/models/Hunts";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import Settings from "../../../../lib/models/Settings";
import shareableUrl from "../../../../lib/shareableUrl";
import ensureBoard from "../../../../methods/ensureBoard";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import ShowOnBoardLink, {
  useHuntHasWhiteboard,
} from "../../board/ShowOnBoardLink";
import CopyToClipboardButton from "../../CopyToClipboardButton";
import { googleDocumentUrl } from "../../DocumentDisplay";
import { PuzzleSideSwitch } from "../../PuzzleDocuments";
import { useForkPuzzlePageContext } from "./ForkPuzzlePageContext";

// The desktop layout embeds the document, so the metadata only needs a way to
// copy its link out
const DocumentCopyLinkButton = ({
  document,
  user,
}: {
  document: GoogleDocumentType;
  user: Meteor.User;
}) => {
  const { t } = useTranslation();
  // The copy goes to someone else, so it mustn't name this viewer's account
  const embedUrl = googleDocumentUrl(document, user);
  const url = embedUrl === undefined ? undefined : shareableUrl(embedUrl);
  let tooltipText: string;
  switch (document.value.type) {
    case "spreadsheet":
      tooltipText = t(
        "puzzle.document.copySheetLink",
        "Copy link to spreadsheet for sharing or advanced features",
      );
      break;
    case "document":
      tooltipText = t(
        "puzzle.document.copyDocLink",
        "Copy link to document for sharing or advanced features",
      );
      break;
    default:
      return null;
  }
  if (!url) {
    return null;
  }
  return (
    <CopyToClipboardButton
      variant="link"
      size="sm"
      tooltipPlacement="right"
      tooltipText={tooltipText}
      text={url}
    >
      <FontAwesomeIcon icon={faCopy} />
    </CopyToClipboardButton>
  );
};

// The sheet/board switch on a puzzle with both, or, for an operator, the
// button that gives a puzzle a board as it has a sheet
const DocumentControls = ({
  puzzle,
  isDesktop,
}: {
  puzzle: PuzzleType;
  isDesktop: boolean;
}) => {
  const { t } = useTranslation();
  const fork = useForkPuzzlePageContext();
  const huntId = puzzle.hunt;
  const puzzleId = puzzle._id;
  const user = useMeteorUser();
  const mayAddBoard = useTracker(
    () =>
      !Flags.active("disable.board") &&
      !!Settings.findOne({ name: "board.service" }) &&
      userMayWritePuzzlesForHunt(user, Hunts.findOne(huntId)) &&
      !Hunts.findOne(huntId)?.isArchived,
    [huntId, user],
  );
  const [addingBoard, setAddingBoard] = useState(false);
  const [addBoardError, setAddBoardError] = useState<string>();
  const showSide = fork?.showSide;
  const addBoard = useCallback(() => {
    setAddingBoard(true);
    setAddBoardError(undefined);
    ensureBoard.call({ huntId, puzzleId }, (error) => {
      setAddingBoard(false);
      if (error) {
        setAddBoardError(error.reason ?? error.message);
      } else {
        showSide?.("board");
      }
    });
  }, [huntId, puzzleId, showSide]);

  if (!fork) {
    return null;
  }
  if (fork.bothSides && isDesktop) {
    const { sheetDocument } = fork;
    return (
      <PuzzleSideSwitch
        shown={fork.shown}
        sheetLabel={
          sheetDocument?.provider === "google" &&
          sheetDocument.value.type === "document"
            ? t("puzzle.board.doc", "Doc")
            : t("puzzle.board.sheet", "Sheet")
        }
        counts={fork.sideCounts}
        onShow={fork.showSide}
        onPreload={fork.mounts.preload}
      />
    );
  }
  if (mayAddBoard && !fork.boardDocument && !puzzle.deleted) {
    return (
      <>
        <Button
          variant="outline-secondary"
          size="sm"
          disabled={addingBoard}
          onClick={addBoard}
        >
          <FontAwesomeIcon icon={faDiagramProject} />{" "}
          {t("puzzle.board.add", "Add board")}
        </Button>
        {addBoardError && (
          <span className="text-danger small">{addBoardError}</span>
        )}
      </>
    );
  }
  return null;
};

// What the fork adds to the metadata's link row: the hunt board link, the
// document's copy-link button on desktop, and the board side controls
const ForkMetadataLinks = ({
  puzzle,
  document,
  isDesktop,
  selfUser,
}: {
  puzzle: PuzzleType;
  document: DocumentType | undefined;
  isDesktop: boolean;
  selfUser: Meteor.User;
}) => {
  const huntHasWhiteboard = useHuntHasWhiteboard(puzzle.hunt);
  return (
    <>
      {huntHasWhiteboard && (
        <ShowOnBoardLink huntId={puzzle.hunt} puzzleId={puzzle._id} />
      )}
      {document?.provider === "google" && isDesktop && (
        <DocumentCopyLinkButton document={document} user={selfUser} />
      )}
      <DocumentControls puzzle={puzzle} isDesktop={isDesktop} />
    </>
  );
};

export default ForkMetadataLinks;
