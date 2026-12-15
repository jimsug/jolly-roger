import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "Users.methods.suppressDingwordsForPuzzle",
  z.tuple([
    z.strictObject({
      hunt: z.string(),
      puzzle: z.string(),
      // The dingword to mute on this puzzle; leave it out to mute them all.
      dingword: z.string().optional(),
      // Only notifications created up to this point are cleared, so a ding
      // that arrives while the request is in flight still gets seen. Send the
      // newest createdAt the client holds for the puzzle (the server's clock),
      // not the client's own clock.
      dismissUntil: z.date(),
    }),
  ]),
  z.void(),
);
