import z from "zod";
import TypedMethod from "../TypedMethod";

// Deletes a board comment from chat, with every reply to it. Its author can
// until someone else replies; operators always can.
export default new TypedMethod(
  "ChatMessages.methods.deleteComment",
  z.tuple([
    z.strictObject({
      chatMessageId: z.string(),
    }),
  ]),
  z.void(),
);
