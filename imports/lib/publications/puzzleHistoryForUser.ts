import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "Puzzles.publications.historyForUser",
  z.tuple([
    z.strictObject({
      puzzleId: z.string(),
    }),
  ]),
);
