import type { Meteor } from "meteor/meteor";
import type React from "react";
import { createContext, useContext } from "react";
import Button from "react-bootstrap/Button";
import ButtonGroup from "react-bootstrap/ButtonGroup";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { JoinElsewherePrompt } from "../../../hooks/fork/useBrowserCallOwner";
import BoardFocusContext from "../../board/BoardFocusContext";
import DocumentDisplay from "../../DocumentDisplay";
import JoinCallElsewhereModal from "../../JoinCallElsewhereModal";
import { PuzzleDocumentLayers } from "../../PuzzleDocuments";
import { PuzzleSidesContext } from "../../puzzleSides";
import FixedLayout from "../../styling/FixedLayout";
import { ForkChatContext } from "../chat/ForkChatContext";
import ForkDeleteChatMessageModal from "../chat/ForkDeleteChatMessageModal";
import type { ForkPuzzlePage } from "./useForkPuzzlePage";

const ForkPuzzlePageContext = createContext<ForkPuzzlePage | undefined>(
  undefined,
);

export const useForkPuzzlePageContext = () => useContext(ForkPuzzlePageContext);

// Takes the place of the fragment around each of the page's layouts, so
// everything in them can reach the fork's state, and adds what floats over
// the page: the minimised chat's ticker, the join-elsewhere prompt and the
// fork's delete dialog.
export const ForkPuzzlePageProvider = ({
  fork,
  joinElsewhere,
  children,
}: {
  fork: ForkPuzzlePage;
  joinElsewhere: JoinElsewherePrompt | undefined;
  children: React.ReactNode;
}) => (
  <ForkPuzzlePageContext value={fork}>
    <ForkChatContext value={fork.chat}>
      <PuzzleSidesContext value={fork.puzzleSides}>
        <BoardFocusContext value={fork.boardFocus}>
          {children}
          {fork.ticker}
          <JoinCallElsewhereModal prompt={joinElsewhere} />
          <ForkDeleteChatMessageModal />
        </BoardFocusContext>
      </PuzzleSidesContext>
    </ForkChatContext>
  </ForkPuzzlePageContext>
);

const ContentPane = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
`;

// What upstream's multiplayer document shows in its place: the board page's
// own content, or, on a puzzle with both a sheet and a board, both sides
// layered so switching keeps each loaded. Otherwise upstream's document.
export function useForkDocumentInner(selfUser: Meteor.User) {
  const fork = useForkPuzzlePageContext();
  if (!fork) {
    return undefined;
  }
  if (fork.content) {
    return <ContentPane>{fork.content}</ContentPane>;
  }
  const { sheetDocument, boardDocument } = fork;
  if (sheetDocument && boardDocument) {
    return (
      <PuzzleDocumentLayers
        sheet={sheetDocument}
        board={boardDocument}
        shown={fork.shown}
        sheetMounted={fork.mounts.sheetMounted}
        boardMounted={fork.mounts.boardMounted}
        boardPaused={fork.mounts.boardPaused}
        selfUser={selfUser}
      />
    );
  }
  return undefined;
}

const NarrowPaneToggle = styled.div`
  display: flex;
  justify-content: center;
  padding: 4px;
`;

const NarrowPanes = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
`;

// Chat stays mounted (and laid out, which its scrolling relies on) while
// hidden, so a call keeps playing and an unsent message survives switching
// panes.
const NarrowPane = styled.div<{ $hidden?: boolean }>`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  visibility: ${({ $hidden }) => ($hidden ? "hidden" : "visible")};
  z-index: ${({ $hidden }) => ($hidden ? -1 : "auto")};
`;

const NarrowDocument = styled.div`
  width: 100%;
  height: 100%;
  flex: auto;
  position: relative;
`;

// The narrow layout when there's a board to show (the board page's, or a
// puzzle's): it gets a pane of its own to switch to, with the metadata and
// chat in the other. The sheet stays a link, as upstream has it.
export function ForkNarrowLayout({
  fork,
  joinElsewhere,
  selfUser,
  deletedModal,
  metadata,
  showMetadataButton,
  chat,
}: {
  fork: ForkPuzzlePage;
  joinElsewhere: JoinElsewherePrompt | undefined;
  selfUser: Meteor.User;
  deletedModal: React.ReactNode;
  metadata: React.ReactNode;
  showMetadataButton: React.ReactNode;
  chat: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { content, boardDocument, narrowPane, setNarrowPane } = fork;
  const narrowContent =
    content ??
    (boardDocument ? (
      <NarrowDocument>
        <DocumentDisplay
          key={boardDocument._id}
          document={boardDocument}
          displayMode="embed"
          user={selfUser}
        />
      </NarrowDocument>
    ) : undefined);
  if (!narrowContent) {
    return null;
  }
  return (
    <ForkPuzzlePageProvider fork={fork} joinElsewhere={joinElsewhere}>
      {deletedModal}
      <FixedLayout $narrow>
        <NarrowPaneToggle>
          <ButtonGroup size="sm">
            <Button
              variant={
                narrowPane === "content" ? "secondary" : "outline-secondary"
              }
              onClick={() => setNarrowPane("content")}
            >
              {t("whiteboard.narrow.board", "Board")}
            </Button>
            <Button
              variant={
                narrowPane === "chat" ? "secondary" : "outline-secondary"
              }
              onClick={() => setNarrowPane("chat")}
            >
              {t("whiteboard.narrow.chat", "Chat")}
            </Button>
          </ButtonGroup>
        </NarrowPaneToggle>
        <NarrowPanes>
          {narrowPane === "content" && <NarrowPane>{narrowContent}</NarrowPane>}
          <NarrowPane $hidden={narrowPane !== "chat"}>
            {!content && metadata}
            {!content && showMetadataButton}
            {chat}
          </NarrowPane>
        </NarrowPanes>
      </FixedLayout>
    </ForkPuzzlePageProvider>
  );
}
