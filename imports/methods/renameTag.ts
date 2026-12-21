import z from "zod";
import TypedMethod from "./TypedMethod";

// Renames a tag. If another tag in the hunt already has the new name (or has it
// as an alias), the two are merged into that tag instead. With
// keepOldNameAsAlias, the old name is kept as an alias so it keeps resolving to
// the surviving tag.
export default new TypedMethod(
  "Tags.methods.rename",
  z.tuple([
    z.strictObject({
      tagId: z.string(),
      name: z.string(),
      keepOldNameAsAlias: z.boolean().optional(),
    }),
  ]),
  z.void(),
);
