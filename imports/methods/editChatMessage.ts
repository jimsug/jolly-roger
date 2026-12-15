import z from "zod";
import TypedMethod from "./TypedMethod";

// Replaces the content of one of the caller's own messages. Reactions, system
// messages and deleted messages can't be edited.
export default new TypedMethod(
  "ChatMessages.methods.edit",
  z.tuple([
    z.strictObject({
      messageId: z.string(),
      // A JSON string, as sendChatMessage takes it
      content: z.string(),
    }),
  ]),
  z.void(),
);
