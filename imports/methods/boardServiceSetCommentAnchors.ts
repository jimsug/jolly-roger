import TypedMethod from "./TypedMethod";

// The board service moving comment pins as its board changes: a node's
// comments come off it when it goes (remembering it in detachedFrom), go
// back when it's restored, and follow a card they're moved onto. Only the
// board service's account may call it, and only for comments in the chat of
// the board the scope names.
export type BoardCommentAnchorUpdate = {
  messageId: string;
  anchor: {
    node?: string;
    detachedFrom?: string;
    x: number;
    y: number;
    puzzle?: string;
  };
};

export const MAX_ANCHOR_UPDATES = 200;

export default new TypedMethod<
  {
    scope: { hunt: string; puzzle?: string };
    updates: BoardCommentAnchorUpdate[];
  },
  void
>("BoardService.methods.setCommentAnchors");
