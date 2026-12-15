import z from "zod";
import TypedMethod from "./TypedMethod";

// Removes one of a tag's aliases, so adding a tag by that name no longer finds
// this tag.
export default new TypedMethod(
  "Tags.methods.removeAlias",
  z.tuple([
    z.strictObject({
      tagId: z.string(),
      alias: z.string(),
    }),
  ]),
  z.void(),
);
