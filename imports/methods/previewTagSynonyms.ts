import z from "zod";
import TypedMethod from "./TypedMethod";

const TagSynonymPreview = z.object({
  huntId: z.string(),
  huntName: z.string(),
  renamed: z.number(),
  merged: z.number(),
});
export type TagSynonymPreview = z.infer<typeof TagSynonymPreview>;

// What applying the current synonym table to existing tags would change, per
// hunt, leaving out hunts it wouldn't touch. Nothing is written.
export default new TypedMethod(
  "Setup.methods.previewTagSynonyms",
  z.tuple([]),
  TagSynonymPreview.array(),
);
