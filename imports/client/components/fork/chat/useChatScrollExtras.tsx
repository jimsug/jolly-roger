import { faArrowDown } from "@fortawesome/free-solid-svg-icons/faArrowDown";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { trace } from "../../../tracing";

// How far from the bottom (in px) still counts as reading the latest messages
const NEAR_BOTTOM_PX = 60;
// How long a message stays highlighted after being scrolled to
export const PULSE_MS = 1000;
// How long a history that opens on a message waits before landing on it a
// second time, once the panes above it have had a chance to render
const RESTORE_SETTLE_MS = 100;

// Sticks to the bottom of the history's scroller without taking any room, so
// the pill floats over the newest messages
const UnreadPillHolder = styled.div`
  position: sticky;
  bottom: 0;
  height: 0;
  display: flex;
  justify-content: center;
  overflow: visible;
`;

const UnreadPill = styled.button`
  flex: none;
  transform: translateY(calc(-100% - 10px));
  background-color: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.chatBadgeText};
  border: none;
  padding: 6px 16px;
  border-radius: 20px;
  cursor: pointer;
  z-index: 100;
  box-shadow: 0 2px 5px rgb(0 0 0 / 30%);
  font-size: 0.9rem;
  font-weight: 600;
  opacity: 0.9;

  &:hover {
    opacity: 1;
  }
`;

// What the fork adds to upstream's useStickToBottom in the chat history: a
// count of messages that came in while scrolled up, with a pill that jumps
// back down; landing on a message (a reply, a pin, a #msg= link) and pulsing
// it; and, when the history opens for a link, landing on that message.
// Within NEAR_BOTTOM_PX of the bottom a new message still pulls the history
// down, as if it were stuck there.
export default function useChatScrollExtras({
  scrollRef,
  scrollToBottom,
  messageCount,
  initialMessageId,
  onInitialMessageShown,
  messageElements,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  scrollToBottom: () => void;
  // Messages shown in the history (not reactions)
  messageCount: number;
  // A message to land on when the history mounts, rather than the bottom
  initialMessageId: string | undefined;
  onInitialMessageShown: () => void;
  // Where the rows register their elements, when it isn't the hook's own
  messageElements?: Map<string, HTMLDivElement>;
}) {
  const { t } = useTranslation();

  // Where the reader was when they last scrolled
  const nearBottom = useRef(true);
  const [unreadCount, setUnreadCount] = useState(0);
  // A layout effect, so it hears the scroll of a landing on a message
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) {
      return undefined;
    }
    const onScroll = () => {
      nearBottom.current =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <=
        NEAR_BOTTOM_PX;
      if (nearBottom.current) {
        setUnreadCount(0);
      }
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [scrollRef]);

  const seenCount = useRef(messageCount);
  useLayoutEffect(() => {
    const added = messageCount - seenCount.current;
    seenCount.current = messageCount;
    if (added <= 0) {
      return;
    }
    trace("useChatScrollExtras new messages", {
      added,
      nearBottom: nearBottom.current,
    });
    if (nearBottom.current) {
      scrollToBottom();
    } else {
      setUnreadCount((count) => count + added);
    }
  }, [messageCount, scrollToBottom]);

  const jumpToBottom = useCallback(() => {
    scrollToBottom();
    setUnreadCount(0);
  }, [scrollToBottom]);

  // The rendered element of each message, so replies, pins and links can
  // scroll to it
  const ownElements = useRef(new Map<string, HTMLDivElement>());
  const messageRefs = useRef(messageElements ?? ownElements.current);
  const registerMessageRef = useCallback(
    (messageId: string, el: HTMLDivElement | null) => {
      if (el) {
        messageRefs.current.set(messageId, el);
      } else {
        messageRefs.current.delete(messageId);
      }
    },
    [],
  );

  const [pulsingMessageId, setPulsingMessageId] = useState<string>();
  const scrollToMessage = useCallback((messageId: string) => {
    const el = messageRefs.current.get(messageId);
    if (!el) {
      trace("useChatScrollExtras scrollToMessage: no such message", {
        messageId,
      });
      return;
    }
    // Scrolling up unpins the history, so new messages leave it be
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setPulsingMessageId(messageId);
  }, []);
  useEffect(() => {
    if (!pulsingMessageId) {
      return undefined;
    }
    const timeout = setTimeout(() => setPulsingMessageId(undefined), PULSE_MS);
    return () => clearTimeout(timeout);
  }, [pulsingMessageId]);

  // Only the value at mount counts: the parent forgets it once shown. This
  // runs after useStickToBottom has put the history at the bottom.
  const [landingMessageId] = useState(initialMessageId);
  useLayoutEffect(() => {
    if (!landingMessageId) {
      return undefined;
    }
    scrollToMessage(landingMessageId);
    onInitialMessageShown();
    // The panes above the history (people, the pinned message) can render
    // after it and move the message, so land on it again a moment later
    const timeout = setTimeout(
      () => scrollToMessage(landingMessageId),
      RESTORE_SETTLE_MS,
    );
    return () => clearTimeout(timeout);
  }, [landingMessageId, scrollToMessage, onInitialMessageShown]);

  const unreadPill =
    unreadCount > 0 ? (
      <UnreadPillHolder>
        <UnreadPill type="button" onClick={jumpToBottom}>
          <FontAwesomeIcon icon={faArrowDown} />{" "}
          {t("chat.newMessages", {
            count: unreadCount,
            shown: unreadCount > 99 ? "99+" : unreadCount,
          })}
        </UnreadPill>
      </UnreadPillHolder>
    ) : null;

  return { unreadPill, registerMessageRef, scrollToMessage, pulsingMessageId };
}
