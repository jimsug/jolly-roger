import z from "zod";
import TypedMethod from "./TypedMethod";

// Registers (or updates) the caller's interest in a locked puzzle.
export default new TypedMethod(
  "Puzzles.methods.registerInterest",
  z.tuple([
    z.strictObject({
      puzzleId: z.string(),
      score: z.int32(),
      comment: z.string().optional(),
    }),
  ]),
  z.void(),
);
