import z from "zod";
import TypedMethod from "./TypedMethod";

// Queues a job that renames every existing tag a synonym rule covers to its
// canonical name, in every hunt, merging where that name is already taken.
export default new TypedMethod(
  "Setup.methods.applyTagSynonyms",
  z.tuple([]),
  z.void(),
);
