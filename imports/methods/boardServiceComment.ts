import TypedMethod from "./TypedMethod";

// The board service acting on a board's comments for the person whose board
// token it passes: the token's scope picks the chat, and the person must be
// allowed to comment there. Only the board service's account may call it.
// A post's id is the service's, so a retry after a lost answer finds the
// comment that landed rather than adding another.
export type BoardCommentAnchor = {
  node?: string;
  x: number;
  y: number;
  puzzle?: string;
};

// What the service asks for. Nested in the arguments rather than being
// them, so the method's types don't spread over the union.
export type BoardCommentAction =
  | {
      op: "post";
      id: string;
      // A JSON string, as sendChatMessage takes it
      content: string;
      // A new thread's pin; a reply names its parent instead
      anchor?: BoardCommentAnchor;
      parentId?: string;
    }
  | { op: "edit"; messageId: string; content: string }
  | { op: "delete"; messageId: string }
  | { op: "react"; messageId: string; emoji: string; on: boolean }
  | { op: "resolve"; messageId: string; resolved: boolean };

export default new TypedMethod<
  { token: string; action: BoardCommentAction },
  string | undefined
>("BoardService.methods.comment");
