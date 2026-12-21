import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import styled from "styled-components";
import Flags from "../../Flags";
import { userMayWritePuzzlesForHunt } from "../../lib/fork/permissions";
import Documents from "../../lib/models/Documents";
import Hunts from "../../lib/models/Hunts";
import Settings from "../../lib/models/Settings";
import boardForHunt from "../../lib/publications/boardForHunt";
import deleteBoard from "../../methods/deleteBoard";
import ensureBoard from "../../methods/ensureBoard";
import { focusBoardComment } from "../boardFrame";
import { useBreadcrumb } from "../hooks/breadcrumb";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import type { BoardFocus } from "./board/BoardFocusContext";
import BoardFocusContext from "./board/BoardFocusContext";
import DocumentDisplay from "./DocumentDisplay";
import PuzzlePage from "./PuzzlePage";
import FixedLayout from "./styling/FixedLayout";

const BOARD_FOCUS: BoardFocus = { focusComment: focusBoardComment };

// The hunt's board on the board service, embedded like a puzzle's document.
// Operators create it (and can remove it); after that every member can
// open it.

// On its own the board takes the window below the navbar
const BoardLayout = styled(FixedLayout)`
  display: flex;
  flex-direction: column;
`;

// Beside the whiteboard puzzle's chat it takes the document's pane, which
// FixedLayout would ignore and cover the chat
const PaneLayout = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
`;

const OperatorBar = styled.div`
  flex: 0 0 auto;
  display: flex;
  justify-content: flex-end;
  padding: 4px 8px;
`;

const Frame = styled.div`
  flex: 1 1 auto;
  position: relative;
`;

const RemoveBoardButton = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string>();
  const open = useCallback(() => {
    setError(undefined);
    setConfirming(true);
  }, []);
  const close = useCallback(() => setConfirming(false), []);
  const remove = useCallback(() => {
    setRemoving(true);
    deleteBoard.call({ huntId }, (err) => {
      setRemoving(false);
      if (err) {
        setError(err.reason ?? err.message);
      } else {
        setConfirming(false);
      }
    });
  }, [huntId]);
  return (
    <>
      <Button size="sm" variant="outline-danger" onClick={open}>
        {t("board.remove.button", "Remove board")}
      </Button>
      <Modal show={confirming} onHide={close}>
        <Modal.Header closeButton>
          <Modal.Title>{t("board.remove.title", "Remove board")}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>
            {t(
              "board.remove.confirm",
              "Everything on this hunt's board is deleted from the board service. Operators can create a fresh one afterwards.",
            )}
          </p>
          {error && <Alert variant="danger">{error}</Alert>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="light" onClick={close} disabled={removing}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button variant="danger" onClick={remove} disabled={removing}>
            {removing
              ? t("board.remove.removing", "Removing…")
              : t("board.remove.button", "Remove board")}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

const EmptyBoard = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const { hunt, canCreate, configured } = useTracker(() => {
    const current = Hunts.findOne(huntId);
    return {
      hunt: current,
      canCreate: userMayWritePuzzlesForHunt(Meteor.user(), current),
      configured: !!Settings.findOne({ name: "board.service" }),
    };
  }, [huntId]);
  const archived = !!hunt?.isArchived;
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();

  const create = useCallback(() => {
    setCreating(true);
    setError(undefined);
    ensureBoard.call({ huntId }, (err) => {
      setCreating(false);
      if (err) setError(err.reason ?? err.message);
    });
  }, [huntId]);

  let body: React.ReactNode;
  if (!configured) {
    body = (
      <p>
        {t(
          "board.empty.unconfigured",
          "This server doesn't have a board service set up.",
        )}
      </p>
    );
  } else if (archived) {
    body = (
      <p>
        {t(
          "board.empty.archived",
          "This hunt is archived, so a board can't be set up for it.",
        )}
      </p>
    );
  } else if (canCreate) {
    body = (
      <>
        <Button onClick={create} disabled={creating}>
          {creating
            ? t("board.empty.creating", "Creating…")
            : t("board.empty.create", "Create board")}
        </Button>
        {error && (
          <Alert variant="danger" className="mt-3">
            {error}
          </Alert>
        )}
      </>
    );
  } else {
    body = (
      <p>
        {t(
          "board.empty.noBoard",
          "An operator hasn't set one up for this hunt yet.",
        )}
      </p>
    );
  }

  return (
    <div>
      <h1>{t("board.title", "Board")}</h1>
      <p>
        {t(
          "board.empty.description",
          "A shared board for laying out this hunt's rounds, puzzles and answers.",
        )}
      </p>
      {body}
    </div>
  );
};

const BoardPage = () => {
  const huntId = useParams<"huntId">().huntId!;
  const { t } = useTranslation();
  useBreadcrumb({
    title: t("board.title", "Board"),
    path: `/hunts/${huntId}/board`,
  });
  const disabled = useTracker(() => Flags.active("disable.board"), []);
  const loading = useTypedSubscribe(boardForHunt, { huntId });
  const board = useTracker(
    () =>
      Documents.findOne({
        hunt: huntId,
        provider: "board",
        puzzle: { $exists: false },
      }),
    [huntId],
  );
  const { user, canRemove } = useTracker(() => {
    const current = Meteor.user();
    const hunt = Hunts.findOne(huntId);
    return {
      user: current,
      canRemove: userMayWritePuzzlesForHunt(current, hunt) && !hunt?.isArchived,
    };
  }, [huntId]);

  if (disabled) {
    return (
      <Alert variant="info">
        {t("board.disabled", "The board is turned off.")}
      </Alert>
    );
  }
  if (loading()) {
    return <div>{t("common.loading", "loading")}...</div>;
  }
  if (!board || !user) {
    return <EmptyBoard huntId={huntId} />;
  }

  const boardContent = (
    <>
      {canRemove && (
        <OperatorBar>
          <RemoveBoardButton huntId={huntId} />
        </OperatorBar>
      )}
      <Frame>
        <DocumentDisplay document={board} displayMode="embed" user={user} />
      </Frame>
    </>
  );
  // A board made before boards had a whiteboard puzzle gets one when its
  // token is first minted; until then it's shown on its own
  if (!board.value.chatPuzzle) return <BoardLayout>{boardContent}</BoardLayout>;

  // The whiteboard puzzle's chat and call around the board, as a puzzle's
  // page has them around its document. Its comments are in that chat, and
  // "show on board" there asks the board to show one.
  return (
    <BoardFocusContext value={BOARD_FOCUS}>
      <PuzzlePage
        puzzleIdOverride={board.value.chatPuzzle}
        content={<PaneLayout>{boardContent}</PaneLayout>}
      />
    </BoardFocusContext>
  );
};

export default BoardPage;
