import z from "zod";
import TypedPublication from "./TypedPublication";

export default new TypedPublication(
  "Mediasoup.publications.metadataAll",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
    }),
  ]),
);
