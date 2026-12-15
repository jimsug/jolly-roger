import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "ChatMessages.methods.setPin",
  z.tuple([
    z.strictObject({
      messageId: z.string(),
      pinned: z.boolean(),
    }),
  ]),
  z.void(),
);
