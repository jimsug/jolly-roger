import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "ChatNotifications.methods.dismissForPuzzle",
  z.tuple([
    z.strictObject({
      hunt: z.string(),
      puzzle: z.string(),
      // Only notifications created up to this point are dismissed, so a ding
      // that arrives while the request is in flight still gets seen. Send the
      // newest createdAt the client holds for the puzzle (the server's clock),
      // not the client's own clock.
      dismissUntil: z.date(),
    }),
  ]),
  z.void(),
);
