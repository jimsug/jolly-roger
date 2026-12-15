import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "ChatMessages.methods.send",
  z.tuple([
    z.strictObject({
      puzzleId: z.string(),
      content: z.string(),
      // The message this one replies to, which must be on the same puzzle
      parentId: z.string().optional(),
    }),
  ]),
  z.void(),
);
