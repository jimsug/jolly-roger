import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import chatMessagePlainText from "../../../../lib/chatMessagePlainText";
import isReaction from "../../../../lib/isReaction";
import Puzzles from "../../../../lib/models/Puzzles";
import type { TickerSyncMessage, TickerToastType } from "../../ChatTicker";
import ChatTicker, {
  isTickerSyncMessage,
  tickerDuration,
} from "../../ChatTicker";
import type { ForkChatMessage } from "../chat/ForkChatContext";

// Messages that arrive while the chat is minimised show as ticker toasts and
// count on the restore button until it is restored or they are dismissed, in
// place of upstream's bringing the chat back for every message. Tabs on the
// same puzzle keep their tickers in step. The page is reused when the route
// changes puzzle in place, so each toast is kept with its puzzle and only
// shown on that one.
export default function useMinimizedChatTicker({
  huntId,
  puzzleId,
  chatDataLoading,
  chatMessages,
  displayNames,
  isChatMinimized,
  restoreChatToMessage,
}: {
  huntId: string;
  puzzleId: string;
  chatDataLoading: boolean;
  chatMessages: ForkChatMessage[];
  displayNames: Map<string, string>;
  isChatMinimized: boolean;
  restoreChatToMessage: (messageId?: string) => void;
}) {
  const [tickerQueue, setTickerQueue] = useState<TickerToastType[]>([]);
  const [messagesWhileMinimized, setMessagesWhileMinimized] = useState<
    { puzzleId: string; id: string }[]
  >([]);
  const tickerToasts = useMemo(
    () => tickerQueue.filter((m) => m.puzzleId === puzzleId),
    [tickerQueue, puzzleId],
  );
  const missedMessages = useMemo(
    () => messagesWhileMinimized.filter((m) => m.puzzleId === puzzleId).length,
    [messagesWhileMinimized, puzzleId],
  );
  const [isTickerHovered, setIsTickerHovered] = useState(false);
  const tickerHoverTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tickerChannel = useRef<BroadcastChannel>(undefined);
  const lastSeenMessageTs = useRef(0);
  // The puzzle that timestamp belongs to
  const lastSeenPuzzleId = useRef(puzzleId);

  // For the puzzle links in a toast
  const puzzleTitles = useTracker(
    () => new Map(Puzzles.find({ hunt: huntId }).map((p) => [p._id, p.title])),
    [huntId],
  );

  useEffect(() => {
    const channel = new BroadcastChannel(`puzzle_ticker_${puzzleId}`);
    channel.addEventListener("message", (event: MessageEvent) => {
      const message: unknown = event.data;
      if (!isTickerSyncMessage(message)) {
        return;
      }
      switch (message.type) {
        case "dismiss":
          setTickerQueue((prev) => prev.filter((m) => m.id !== message.id));
          if (!message.auto) {
            setMessagesWhileMinimized((prev) =>
              prev.filter((m) => m.id !== message.id),
            );
          }
          break;
        case "clear":
          setTickerQueue([]);
          setMessagesWhileMinimized([]);
          break;
        default:
          message satisfies never;
      }
    });
    tickerChannel.current = channel;
    return () => {
      channel.close();
      tickerChannel.current = undefined;
    };
  }, [puzzleId]);

  const broadcastTicker = useCallback((message: TickerSyncMessage) => {
    tickerChannel.current?.postMessage(message);
  }, []);

  // Restoring the chat, however it happens, clears the ticker
  const wasMinimized = useRef(isChatMinimized);
  useEffect(() => {
    if (wasMinimized.current && !isChatMinimized) {
      setTickerQueue([]);
      setMessagesWhileMinimized([]);
      setIsTickerHovered(false);
      broadcastTicker({ type: "clear" });
    }
    wasMinimized.current = isChatMinimized;
  }, [isChatMinimized, broadcastTicker]);

  useEffect(() => {
    if (chatDataLoading) {
      // chatMessages is empty until then, which is not the same as nothing
      // having been seen
      return;
    }
    const newest = chatMessages.at(-1)?.timestamp.getTime() ?? 0;
    if (lastSeenPuzzleId.current !== puzzleId) {
      // Another puzzle's history is not news
      lastSeenPuzzleId.current = puzzleId;
      lastSeenMessageTs.current = newest;
      setIsTickerHovered(false);
      return;
    }
    if (!isChatMinimized) {
      lastSeenMessageTs.current = newest;
      return;
    }
    const lastSeen = lastSeenMessageTs.current;
    lastSeenMessageTs.current = newest;
    const toasts: TickerToastType[] = [];
    for (const message of chatMessages) {
      if (
        message.sender === undefined ||
        message.timestamp.getTime() <= lastSeen ||
        !message.content ||
        isReaction(message)
      ) {
        continue;
      }
      const text = chatMessagePlainText(
        message.content,
        displayNames,
        puzzleTitles,
      );
      toasts.push({
        puzzleId,
        id: message._id,
        text,
        sender: displayNames.get(message.sender) ?? "???",
        duration: tickerDuration(text),
      });
    }
    if (toasts.length === 0) {
      return;
    }
    setTickerQueue((prev) => [...prev, ...toasts]);
    setMessagesWhileMinimized((prev) => [
      ...prev,
      ...toasts.map((toast) => ({ puzzleId, id: toast.id })),
    ]);
  }, [
    chatMessages,
    chatDataLoading,
    puzzleId,
    isChatMinimized,
    displayNames,
    puzzleTitles,
  ]);

  const dismissTickerMessage = useCallback(
    (id: string, auto: boolean) => {
      setTickerQueue((prev) => prev.filter((m) => m.id !== id));
      if (!auto) {
        // Dismissed by hand counts as read
        setMessagesWhileMinimized((prev) => prev.filter((m) => m.id !== id));
      }
      broadcastTicker({ type: "dismiss", id, auto });
    },
    [broadcastTicker],
  );

  const onTickerMouseEnter = useCallback(() => {
    clearTimeout(tickerHoverTimeout.current);
    setIsTickerHovered(true);
  }, []);
  const onTickerMouseLeave = useCallback(() => {
    // A short grace period before the countdown resumes
    clearTimeout(tickerHoverTimeout.current);
    tickerHoverTimeout.current = setTimeout(
      () => setIsTickerHovered(false),
      500,
    );
  }, []);
  useEffect(() => () => clearTimeout(tickerHoverTimeout.current), []);

  const ticker =
    isChatMinimized && tickerToasts.length > 0 ? (
      <ChatTicker
        toasts={tickerToasts}
        isHovered={isTickerHovered}
        onMouseEnter={onTickerMouseEnter}
        onMouseLeave={onTickerMouseLeave}
        dismiss={dismissTickerMessage}
        onRestore={restoreChatToMessage}
      />
    ) : null;

  return { ticker, missedMessages };
}
