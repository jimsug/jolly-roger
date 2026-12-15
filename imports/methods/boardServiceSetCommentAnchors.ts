import z from "zod";
import TypedMethod from "./TypedMethod";

// The board service moving comment pins as its board changes: a node's
// comments come off it when it goes (remembering it in detachedFrom), go
// back when it's restored, and follow a card they're moved onto. Only the
// board service's account may call it, and only for comments in the chat of
// the board the scope names.
const BoardCommentAnchorUpdate = z.strictObject({
  messageId: z.string(),
  anchor: z.strictObject({
    node: z.string().optional(),
    detachedFrom: z.string().optional(),
    x: z.number(),
    y: z.number(),
    puzzle: z.string().optional(),
  }),
});
export type BoardCommentAnchorUpdate = z.infer<typeof BoardCommentAnchorUpdate>;

const MAX_ANCHOR_UPDATES = 200;

export default new TypedMethod(
  "BoardService.methods.setCommentAnchors",
  z.tuple([
    z.strictObject({
      scope: z.strictObject({
        hunt: z.string(),
        puzzle: z.string().optional(),
      }),
      updates: BoardCommentAnchorUpdate.array().max(MAX_ANCHOR_UPDATES),
    }),
  ]),
  z.void(),
);
