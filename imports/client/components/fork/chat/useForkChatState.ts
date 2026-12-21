import { useLayoutEffect, useMemo, useRef, useState } from "react";
import isReaction from "../../../../lib/isReaction";
import ChatMessages from "../../../../lib/models/ChatMessages";
import useObservedFind from "../../../hooks/useObservedFind";
import type {
  ForkChat,
  ForkChatHistoryApi,
  ForkChatMessage,
} from "./ForkChatContext";
import { ForkChatStore } from "./ForkChatContext";

const NO_MESSAGES: ForkChatMessage[] = [];

// What the rows need from the whole list: reactions grouped by the message
// they're on, the comments others have replied to, and the newest pin
function derive(messages: ForkChatMessage[]) {
  const reactionsByParent = new Map<string, ForkChatMessage[]>();
  const commentAuthors = new Map<string, string | undefined>();
  let pinnedMessage: ForkChatMessage | undefined;
  messages.forEach((message) => {
    if (message.parentId && isReaction(message)) {
      let reactions = reactionsByParent.get(message.parentId);
      if (!reactions) {
        reactions = [];
        reactionsByParent.set(message.parentId, reactions);
      }
      reactions.push(message);
      return;
    }
    if (message.comment) {
      commentAuthors.set(message._id, message.sender);
    }
    if (
      message.pinTs &&
      message.content &&
      (!pinnedMessage?.pinTs || message.pinTs > pinnedMessage.pinTs)
    ) {
      pinnedMessage = message;
    }
  });
  const commentsWithOthersReplies = new Set<string>();
  messages.forEach((message) => {
    if (
      message.thread &&
      !isReaction(message) &&
      message.sender !== commentAuthors.get(message.thread)
    ) {
      commentsWithOthersReplies.add(message.thread);
    }
  });
  return { reactionsByParent, commentsWithOthersReplies, pinnedMessage };
}

// The fork's chat state for a puzzle page: its own look at the puzzle's
// messages (reactions included, which upstream's history leaves to the rows
// to hide), the reply being written, the delete being asked about, and the
// history's scrolling for anything outside it that lands on a message.
export default function useForkChatState({
  huntId,
  puzzleId,
  chatDataLoading,
  displayNames,
  initialMessageId,
  onInitialMessageShown,
}: {
  huntId: string;
  puzzleId: string;
  chatDataLoading: boolean;
  displayNames: Map<string, string>;
  initialMessageId: string | undefined;
  onInitialMessageShown: () => void;
}) {
  // Unchanged messages keep their objects, so what rows select holds
  const messages: ForkChatMessage[] =
    useObservedFind(
      () =>
        chatDataLoading
          ? undefined
          : ChatMessages.find({ puzzle: puzzleId }, { sort: { timestamp: 1 } }),
      [puzzleId, chatDataLoading],
    ) ?? NO_MESSAGES;
  const derived = useMemo(() => derive(messages), [messages]);

  const [store] = useState(
    () =>
      new ForkChatStore({
        messages,
        ...derived,
        displayNames,
        replyingTo: undefined,
        pulsingMessageId: undefined,
        initialMessageId,
        deleting: undefined,
      }),
  );
  store.update({ messages, ...derived, displayNames, initialMessageId });
  useLayoutEffect(() => {
    store.notify();
  }, [store, messages, derived, displayNames, initialMessageId]);
  // The page is reused when the route changes puzzle in place, and a reply
  // only counts on the puzzle it was started on
  useLayoutEffect(() => {
    store.set({ replyingTo: undefined, deleting: undefined });
  }, [store, puzzleId]);

  const shownCallback = useRef(onInitialMessageShown);
  useLayoutEffect(() => {
    shownCallback.current = onInitialMessageShown;
  }, [onInitialMessageShown]);
  const history = useRef<ForkChatHistoryApi>(undefined);
  const focusInput = useRef<() => void>(undefined);
  const [messageElements] = useState(() => new Map<string, HTMLDivElement>());

  const chat = useMemo<ForkChat>(
    () => ({
      store,
      huntId,
      puzzleId,
      messageElements,
      reply: (messageId) => {
        store.set({ replyingTo: messageId });
        focusInput.current?.();
      },
      cancelReply: () => store.set({ replyingTo: undefined }),
      requestDelete: (message) => store.set({ deleting: message }),
      cancelDelete: () => store.set({ deleting: undefined }),
      initialMessageShown: () => shownCallback.current(),
      scrollToMessage: (messageId) => {
        if (!history.current) {
          return false;
        }
        history.current.scrollToMessage(messageId);
        return true;
      },
      registerHistory: (api) => {
        history.current = api;
        return () => {
          if (history.current === api) {
            history.current = undefined;
          }
        };
      },
      registerInput: (focus) => {
        focusInput.current = focus;
        return () => {
          if (focusInput.current === focus) {
            focusInput.current = undefined;
          }
        };
      },
    }),
    [store, huntId, puzzleId, messageElements],
  );

  return { chat, messages };
}
