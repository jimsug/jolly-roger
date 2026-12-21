// The fork's theme colours, spread into upstream's light and dark themes in
// ../theme. Keys are the same as before, so components still read them from
// theme.colors.
export interface ForkThemeColors {
  textSecondary: string;
  puzzleSpanText: string;
  selectedPuzzleSpanShadow: string;
  // Pinned messages (pinnedChatMessageBackground is the highlight on
  // messages that ding the viewer)
  pinnedMessageBackground: string;
  pulseChatMessageBackground: string;
  replyChatMessageBackground: string;
  replyingToBackground: string;
  replyButtonText: string;
  hoverReplyButtonText: string;
  chatActionHoverBackground: string;
  ownReactionBackground: string;
  ownReactionBorder: string;
  chatBadgeText: string;
  missedMessagesBadgeBackground: string;
  bookmarkedIcon: string;
  priorityHighIcon: string;
  // The stripes across a locked puzzle's row and board card
  lockedPuzzleStripe: string;
  notesHeaderShadow: string;
  // Someone on a puzzle: online, idle (only hidden tabs for a while) or away,
  // as the chat pane's dots and the avatar stacks' rings show it
  presence: {
    online: string;
    idle: string;
    away: string;
  };
  // The puzzle history page: the kinds of interaction someone had with a
  // puzzle, and the solved icon
  historyActiveInteraction: string;
  historySolvedIcon: string;
  // Five steps from "no activity" to "most activity"
  contributionsGraph: readonly [string, string, string, string, string];
}

export const forkLightColors: ForkThemeColors = {
  textSecondary: "#6c757d",
  puzzleSpanText: "inherit",
  selectedPuzzleSpanShadow: "#b4d5ff",
  pinnedMessageBackground: "#ffff70",
  pulseChatMessageBackground: "rgb(255 193 7 / 70%)",
  replyChatMessageBackground: "#e0f0ff",
  replyingToBackground: "#eee",
  replyButtonText: "#666",
  hoverReplyButtonText: "#000",
  chatActionHoverBackground: "#e0ecfc",
  ownReactionBackground: "#ced0ed",
  ownReactionBorder: "var(--bs-primary)",
  chatBadgeText: "white",
  missedMessagesBadgeBackground: "var(--bs-danger)",
  bookmarkedIcon: "var(--bs-warning)",
  priorityHighIcon: "red",
  lockedPuzzleStripe: "rgb(128 128 128 / 10%)",
  notesHeaderShadow: "rgb(0 0 0 / 20%)",
  presence: {
    online: "var(--bs-success)",
    idle: "var(--bs-warning)",
    away: "var(--bs-secondary)",
  },
  historyActiveInteraction: "var(--bs-success)",
  historySolvedIcon: "var(--bs-success)",
  contributionsGraph: ["#ebedf0", "#c6e48b", "#7bc96f", "#239a3b", "#196127"],
};

export const forkDarkColors: ForkThemeColors = {
  textSecondary: "#aaa",
  puzzleSpanText: "inherit",
  selectedPuzzleSpanShadow: "#b4d5ff",
  pinnedMessageBackground: "rgb(92, 56, 17)",
  pulseChatMessageBackground: "rgb(255 193 7 / 70%)",
  replyChatMessageBackground: "rgb(0, 56, 109)",
  replyingToBackground: "#383838",
  replyButtonText: "#aaa",
  hoverReplyButtonText: "#fff",
  chatActionHoverBackground: "#444",
  ownReactionBackground: "#4649ef",
  ownReactionBorder: "var(--bs-primary)",
  chatBadgeText: "white",
  missedMessagesBadgeBackground: "var(--bs-danger)",
  bookmarkedIcon: "var(--bs-warning)",
  priorityHighIcon: "red",
  lockedPuzzleStripe: "rgb(128 128 128 / 10%)",
  notesHeaderShadow: "rgb(0 0 0 / 20%)",
  presence: {
    online: "var(--bs-success)",
    idle: "var(--bs-warning)",
    away: "var(--bs-secondary)",
  },
  historyActiveInteraction: "var(--bs-success)",
  historySolvedIcon: "var(--bs-success)",
  contributionsGraph: ["#22272e", "#004225", "#006d32", "#30a14e", "#39d353"],
};
