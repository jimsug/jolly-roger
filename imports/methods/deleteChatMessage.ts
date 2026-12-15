import z from "zod";
import TypedMethod from "./TypedMethod";

// Deletes one of the caller's own messages, leaving a "Message deleted"
// placeholder in its place. A reaction goes through removeChatReaction instead.
export default new TypedMethod(
  "ChatMessages.methods.delete",
  z.tuple([
    z.strictObject({
      messageId: z.string(),
    }),
  ]),
  z.void(),
);
