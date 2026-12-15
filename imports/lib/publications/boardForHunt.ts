import z from "zod";
import TypedPublication from "./TypedPublication";

// The hunt's board documents, and whether a board service is set up
export default new TypedPublication(
  "Documents.publications.boardForHunt",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
    }),
  ]),
);
