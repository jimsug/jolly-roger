import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "PuzzleInterests.publications.forHunt",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
      // Narrows it to one puzzle's interest
      puzzleId: z.string().optional(),
    }),
  ]),
);
