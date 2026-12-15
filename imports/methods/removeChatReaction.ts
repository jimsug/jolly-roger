import z from "zod";
import TypedMethod from "./TypedMethod";

// Removes one of the caller's own reactions; ordinary messages can't be
// removed.
export default new TypedMethod(
  "ChatMessages.methods.removeReaction",
  z.tuple([
    z.strictObject({
      messageId: z.string(),
    }),
  ]),
  z.void(),
);
