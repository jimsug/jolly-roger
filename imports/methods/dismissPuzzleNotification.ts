import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "PuzzleNotifications.methods.dismiss",
  z.tuple([
    z.strictObject({
      puzzleNotificationId: z.string(),
    }),
  ]),
  z.void(),
);
