import z from "zod";
import TypedMethod from "./TypedMethod";

// Removes the hunt's board (or the puzzle's when puzzleId is given) from
// the board service
export default new TypedMethod(
  "Hunts.methods.deleteBoard",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
      puzzleId: z.string().optional(),
    }),
  ]),
  z.void(),
);
