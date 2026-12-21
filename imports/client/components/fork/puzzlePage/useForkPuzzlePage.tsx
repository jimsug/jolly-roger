import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import ChatMessages from "../../../../lib/models/ChatMessages";
import { usePersistedSidebarWidth } from "../../../hooks/fork/persistedState";
import type { BoardFocus } from "../../board/BoardFocusContext";
import type { ForkChat } from "../chat/ForkChatContext";
import useForkChatState from "../chat/useForkChatState";
import useMinimizedChatTicker from "./useMinimizedChatTicker";
import usePuzzleBoardSides from "./usePuzzleBoardSides";

// A minimised chat stays minimised when a message comes in, which shows in
// the ticker instead (upstream brings the chat back)
export const minimisedChatShowsTicker = true;

// The chat pane's width as last dragged, kept across puzzles, for the page's
// starting width
export function useRememberedSidebarWidth(defaultWidth: number) {
  return usePersistedSidebarWidth(defaultWidth)[0];
}

// Chat notifications link straight to the message that dinged (#msg=). Each
// link is followed once: a new location.key is a new one, even to the same
// message, but minimising the chat afterwards isn't. A comment's link shows
// the comment on the board too.
function useChatMessageDeepLink({
  isChatMinimized,
  restoreChatToMessage,
  landOnMessage,
  chat,
  boardDocument,
  chatDataLoading,
  boardFocus,
}: {
  isChatMinimized: boolean;
  restoreChatToMessage: (messageId?: string) => void;
  landOnMessage: (messageId: string) => void;
  chat: ForkChat;
  boardDocument: unknown;
  chatDataLoading: boolean;
  boardFocus: BoardFocus | undefined;
}) {
  const location = useLocation();
  const messageIdFromHash = /^#msg=(.+)$/.exec(location.hash)?.[1];

  const followedLink = useRef<string>(undefined);
  useEffect(() => {
    const link = `${location.key}#msg=${messageIdFromHash}`;
    if (!messageIdFromHash || followedLink.current === link) {
      return;
    }
    followedLink.current = link;
    if (isChatMinimized) {
      restoreChatToMessage(messageIdFromHash);
    } else if (!chat.scrollToMessage(messageIdFromHash)) {
      // Still loading, as on arriving by the link
      landOnMessage(messageIdFromHash);
    }
  }, [
    messageIdFromHash,
    location.key,
    isChatMinimized,
    restoreChatToMessage,
    landOnMessage,
    chat,
  ]);

  const followedCommentLink = useRef<string>(undefined);
  useEffect(() => {
    if (!messageIdFromHash || !boardDocument || chatDataLoading) return;
    const link = `${location.key}#msg=${messageIdFromHash}`;
    if (followedCommentLink.current === link) return;
    followedCommentLink.current = link;
    const message = ChatMessages.findOne(messageIdFromHash);
    const thread = message?.comment ? message._id : message?.thread;
    if (thread) boardFocus?.focusComment(thread);
  }, [
    messageIdFromHash,
    location.key,
    boardDocument,
    chatDataLoading,
    boardFocus,
  ]);
}

// Everything the fork adds to the puzzle page, gathered so the page itself
// keeps upstream's shape: the sheet and board sides, the chat's reply, pin
// and reaction state, the minimised-chat ticker, #msg= links, the remembered
// chat width and the narrow layout's board pane.
export default function useForkPuzzlePage({
  huntId,
  puzzleId,
  content,
  showContentFor,
  subscribersTopic,
  subscribersLoading,
  puzzleDataLoading,
  chatDataLoading,
  displayNames,
  isDesktop,
  isChatMinimized,
  setIsChatMinimized,
}: {
  huntId: string;
  puzzleId: string;
  // The board page's own canvas, shown in place of the puzzle's document
  content: React.ReactNode | undefined;
  showContentFor: string | undefined;
  subscribersTopic: string;
  subscribersLoading: () => boolean;
  puzzleDataLoading: boolean;
  chatDataLoading: boolean;
  displayNames: Map<string, string>;
  isDesktop: boolean;
  isChatMinimized: boolean;
  setIsChatMinimized: (minimized: boolean) => void;
}) {
  const [narrowPane, setNarrowPane] = useState<"content" | "chat">("content");
  useEffect(() => {
    if (showContentFor) setNarrowPane("content");
  }, [showContentFor]);
  const showContent = useCallback(() => setNarrowPane("content"), []);

  const sides = usePuzzleBoardSides({
    puzzleId,
    subscribersTopic,
    subscribersLoading,
    puzzleDataLoading,
    isDesktop,
    showContent,
  });

  // A message for the chat history to land on when it next mounts, rather
  // than the bottom: one a ticker toast or a #msg= link brings the chat back
  // for, or a link followed before the history is showing. The history says
  // once it has.
  const [pendingScrollTo, setPendingScrollTo] = useState<string>();
  const clearPendingScrollTo = useCallback(
    () => setPendingScrollTo(undefined),
    [],
  );
  const { chat, messages } = useForkChatState({
    huntId,
    puzzleId,
    chatDataLoading,
    displayNames,
    initialMessageId: pendingScrollTo,
    onInitialMessageShown: clearPendingScrollTo,
  });

  const restoreChatToMessage = useCallback(
    (messageId?: string) => {
      setPendingScrollTo(messageId);
      setIsChatMinimized(false);
    },
    [setIsChatMinimized],
  );
  const { ticker, missedMessages } = useMinimizedChatTicker({
    huntId,
    puzzleId,
    chatDataLoading,
    chatMessages: messages,
    displayNames,
    isChatMinimized,
    restoreChatToMessage,
  });

  useChatMessageDeepLink({
    isChatMinimized,
    restoreChatToMessage,
    landOnMessage: setPendingScrollTo,
    chat,
    boardDocument: sides.boardDocument,
    chatDataLoading,
    boardFocus: sides.boardFocus,
  });

  // One chat width is kept across puzzles, remembered only once a drag ends:
  // the window-resize clamp reports sizes too, and a briefly narrow window
  // shouldn't shrink the chat for good
  const [, setPersistedSidebarWidth] = usePersistedSidebarWidth(0);
  const commitSidebarWidth = useCallback(
    (newSize: number) => {
      if (!isChatMinimized) {
        setPersistedSidebarWidth(newSize);
      }
    },
    [isChatMinimized, setPersistedSidebarWidth],
  );

  return {
    ...sides,
    content,
    chat,
    ticker,
    missedMessages,
    narrowPane,
    setNarrowPane,
    commitSidebarWidth,
    // The chat holds the full call panel, so the navbar chip stands in only
    // while that's off screen: minimised on desktop, or behind the board in
    // the narrow layout
    callArgs: {
      panelVisible: isDesktop
        ? !isChatMinimized
        : (!content && !sides.boardDocument) || narrowPane === "chat",
    },
  };
}

export type ForkPuzzlePage = ReturnType<typeof useForkPuzzlePage>;
