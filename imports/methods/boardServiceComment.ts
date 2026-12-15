import z from "zod";
import TypedMethod from "./TypedMethod";

// The board service acting on a board's comments for the person whose board
// token it passes: the token's scope picks the chat, and the person must be
// allowed to comment there. Only the board service's account may call it.
// A post's id is the service's, so a retry after a lost answer finds the
// comment that landed rather than adding another.
const BoardCommentAnchor = z.strictObject({
  node: z.string().optional(),
  x: z.number(),
  y: z.number(),
  puzzle: z.string().optional(),
});
export type BoardCommentAnchor = z.infer<typeof BoardCommentAnchor>;

// What the service asks for. Nested in the arguments rather than being
// them, so the method's types don't spread over the union.
const BoardCommentAction = z.union([
  z.strictObject({
    op: z.literal("post"),
    id: z.string(),
    // A JSON string, as sendChatMessage takes it
    content: z.string(),
    // A new thread's pin; a reply names its parent instead
    anchor: BoardCommentAnchor.optional(),
    parentId: z.string().optional(),
  }),
  z.strictObject({
    op: z.literal("edit"),
    messageId: z.string(),
    content: z.string(),
  }),
  z.strictObject({ op: z.literal("delete"), messageId: z.string() }),
  z.strictObject({
    op: z.literal("react"),
    messageId: z.string(),
    emoji: z.string(),
    on: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("resolve"),
    messageId: z.string(),
    resolved: z.boolean(),
  }),
]);
export type BoardCommentAction = z.infer<typeof BoardCommentAction>;

export default new TypedMethod(
  "BoardService.methods.comment",
  z.tuple([
    z.strictObject({
      token: z.string(),
      action: BoardCommentAction,
    }),
  ]),
  z.string().optional(),
);
