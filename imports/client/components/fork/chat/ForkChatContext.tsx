import { createContext, useContext, useSyncExternalStore } from "react";
import type { ChatMessageType } from "../../../../lib/models/ChatMessages";

export type ForkChatMessage = Pick<
  ChatMessageType,
  | "_id"
  | "hunt"
  | "puzzle"
  | "content"
  | "sender"
  | "timestamp"
  | "pinTs"
  | "parentId"
  | "comment"
  | "thread"
  | "edited"
  | "editedAt"
>;

// What the fork's rows need beyond upstream's chat message fields
export type ForkChatFields =
  "pinTs" | "parentId" | "comment" | "thread" | "editedAt";

// Shared by every message without reactions, so what a row selects holds
export const NO_REACTIONS: ForkChatMessage[] = [];

export type ForkChatState = {
  // Every message on the puzzle, reactions included
  messages: ForkChatMessage[];
  reactionsByParent: Map<string, ForkChatMessage[]>;
  // Board comments someone other than their author has replied to, which
  // only an operator can delete (from the board)
  commentsWithOthersReplies: Set<string>;
  pinnedMessage: ForkChatMessage | undefined;
  displayNames: Map<string, string>;
  // The message a reply is being written to
  replyingTo: string | undefined;
  pulsingMessageId: string | undefined;
  // A message for the history to land on when it next mounts
  initialMessageId: string | undefined;
  // The message being asked about deleting
  deleting: ForkChatMessage | undefined;
};

// The fork's chat state, kept outside React so each message row re-renders
// only when what it selects (its reactions, whether it's being replied to)
// changes, not on every message.
export class ForkChatStore {
  private state: ForkChatState;

  private listeners = new Set<() => void>();

  constructor(state: ForkChatState) {
    this.state = state;
  }

  getState = () => this.state;

  set(partial: Partial<ForkChatState>) {
    this.state = { ...this.state, ...partial };
    this.notify();
  }

  // Takes new values while the page renders, without telling anyone yet, so
  // a component mounting in that same render (a history restored to land on
  // a message) starts from them; notify() follows once it has committed.
  update(partial: Partial<ForkChatState>) {
    const changed = (Object.keys(partial) as (keyof ForkChatState)[]).some(
      (key) => partial[key] !== this.state[key],
    );
    if (changed) {
      this.state = { ...this.state, ...partial };
    }
  }

  notify() {
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export type ForkChatHistoryApi = {
  scrollToMessage: (messageId: string) => void;
};

export type ForkChat = {
  store: ForkChatStore;
  huntId: string;
  puzzleId: string;
  // The rendered element of each history row, so replies, pins and links can
  // scroll to it
  messageElements: Map<string, HTMLDivElement>;
  reply: (messageId: string) => void;
  cancelReply: () => void;
  requestDelete: (message: ForkChatMessage) => void;
  cancelDelete: () => void;
  initialMessageShown: () => void;
  // Says whether the history was there to scroll
  scrollToMessage: (messageId: string) => boolean;
  registerHistory: (api: ForkChatHistoryApi) => () => void;
  registerInput: (focus: () => void) => () => void;
};

export const ForkChatContext = createContext<ForkChat | undefined>(undefined);

export const useForkChat = () => useContext(ForkChatContext);

const emptyStore = new ForkChatStore({
  messages: [],
  reactionsByParent: new Map(),
  commentsWithOthersReplies: new Set(),
  pinnedMessage: undefined,
  displayNames: new Map(),
  replyingTo: undefined,
  pulsingMessageId: undefined,
  initialMessageId: undefined,
  deleting: undefined,
});

// What a component takes from the fork's chat state. The selector must give
// back the same value for the same state, so pick out stored values rather
// than building new ones.
export function useForkChatSelector<T>(select: (state: ForkChatState) => T) {
  const store = useForkChat()?.store ?? emptyStore;
  return useSyncExternalStore(store.subscribe, () => select(store.getState()));
}

// Set inside the pinned pane, whose copy of a message isn't the history's:
// scrolling mustn't land on it, and it offers no edit or delete
export const PinnedPaneContext = createContext(false);
