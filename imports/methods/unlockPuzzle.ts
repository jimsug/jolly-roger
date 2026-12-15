import z from "zod";
import TypedMethod from "./TypedMethod";

// Unlocks a locked puzzle, optionally setting its URL at the same time.
export default new TypedMethod(
  "Puzzles.methods.unlock",
  z.tuple([
    z.strictObject({
      puzzleId: z.string(),
      url: z.string().optional(),
    }),
  ]),
  z.void(),
);
