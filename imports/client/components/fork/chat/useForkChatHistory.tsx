import type React from "react";
import { useEffect, useLayoutEffect, useMemo } from "react";
import isReaction from "../../../../lib/isReaction";
import type { ForkChatMessage } from "./ForkChatContext";
import { useForkChat, useForkChatSelector } from "./ForkChatContext";
import useChatScrollExtras from "./useChatScrollExtras";

// What the fork adds to upstream's chat history: reactions are shown on the
// message they belong to rather than as messages, and the scrolling extras
// (the unread pill, landing on a message) sit on upstream's
// useStickToBottom.
export default function useForkChatHistory<T extends ForkChatMessage>({
  scrollRef,
  scrollToBottom,
  chatMessages,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  scrollToBottom: () => void;
  chatMessages: T[];
}) {
  const chat = useForkChat();
  const shownMessages = useMemo(
    () => chatMessages.filter((message) => !isReaction(message)),
    [chatMessages],
  );
  const initialMessageId = useForkChatSelector((s) => s.initialMessageId);
  const { unreadPill, scrollToMessage, pulsingMessageId } = useChatScrollExtras(
    {
      scrollRef,
      scrollToBottom,
      messageCount: shownMessages.length,
      initialMessageId,
      onInitialMessageShown: chat?.initialMessageShown ?? noop,
      messageElements: chat?.messageElements,
    },
  );
  useLayoutEffect(
    () => chat?.registerHistory({ scrollToMessage }),
    [chat, scrollToMessage],
  );
  useEffect(() => {
    chat?.store.set({ pulsingMessageId });
  }, [chat, pulsingMessageId]);

  return { shownMessages, extras: unreadPill };
}

const noop = () => undefined;
