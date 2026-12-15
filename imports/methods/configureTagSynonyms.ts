import z from "zod";
import TypedMethod from "./TypedMethod";

// Saves the server-wide tag synonym table, which replaces the built-in one.
// With reset, the saved table goes (rules are ignored) and the built-in one
// applies again.
export default new TypedMethod(
  "Setup.methods.configureTagSynonyms",
  z.tuple([
    z.strictObject({
      // Not TagSynonymRuleSchema: blank names get past this and are reported
      // per rule by tagSynonymRuleProblems instead
      rules: z
        .strictObject({
          kind: z.enum(["prefix", "tag"]),
          match: z.string(),
          to: z.string(),
        })
        .array(),
      reset: z.boolean().optional(),
    }),
  ]),
  z.void(),
);
