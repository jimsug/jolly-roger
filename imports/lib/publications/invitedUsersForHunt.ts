import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "MeteorUsers.publications.invitedForHunt",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
    }),
  ]),
);
