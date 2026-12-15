import z from "zod";
import TypedMethod from "./TypedMethod";

// A short-lived token for the caller to open the hunt's board (or the
// puzzle's) with
export default new TypedMethod(
  "Hunts.methods.boardToken",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
      puzzleId: z.string().optional(),
    }),
  ]),
  z.string(),
);
