import z from "zod";
import TypedMethod from "./TypedMethod";

export default new TypedMethod(
  "Hunts.methods.purgeDocumentCache",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
    }),
  ]),
  z.void(),
);
