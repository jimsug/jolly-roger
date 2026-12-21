import { z } from "zod";
import { foreignKey } from "../typedModel/customTypes";

// The fork's parts of the chat message model, spread into upstream's in
// ../models/ChatMessages

// A link to another puzzle in the same hunt, rendered with its current title
// and solvedness
export const PuzzleBlock = z.object({
  type: z.literal("puzzle"),
  puzzleId: foreignKey,
});
export type ChatMessagePuzzleNodeType = z.infer<typeof PuzzleBlock>;

// The fork's content nodes, and the same as check() patterns
export const forkContentNodes = [PuzzleBlock] as const;
export const forkContentPatterns = [
  {
    type: "puzzle",
    puzzleId: String,
  },
] as const;

// Where a board comment is pinned. With node, x and y are an offset from the
// node's top-left corner in board units; without, they're board coordinates.
const CommentAnchor = z.object({
  node: foreignKey.optional(),
  // The node a free pin came off when that node left the board, so a restore
  // that brings the node back can put the pin back on it.
  detachedFrom: foreignKey.optional(),
  x: z.number(),
  y: z.number(),
  // On a service board, the puzzle of the card the pin is on, set by the
  // service (which knows its nodes) so a comment can tell that puzzle's people
  puzzle: foreignKey.optional(),
  resolvedAt: z.date().optional(),
  resolvedBy: foreignKey.optional(),
});
export type ChatMessageCommentAnchorType = z.infer<typeof CommentAnchor>;

export const forkChatMessageFields = {
  // When set, the message is pinned to the top of the puzzle's chat.
  pinTs: z.date().optional(),
  // The message this one replies to (or, for a reaction, the message it
  // reacts to). Always another message on the same puzzle.
  parentId: foreignKey.optional(),
  // Set on the message that starts a board comment thread. Replies are
  // ordinary chat replies to it.
  comment: CommentAnchor.optional(),
  // The comment a reply (at any depth) belongs to. Written only by the
  // server.
  thread: foreignKey.optional(),
  // When the sender last changed the message's content, set beside `edited`.
  editedAt: z.date().optional(),
};
