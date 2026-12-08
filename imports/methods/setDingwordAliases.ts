import { z } from "zod";
import TypedMethod from "./TypedMethod";

export const MAX_ALIASES_PER_DINGWORD = 5;
const MAX_ALIAS_LENGTH = 40;

// Sets the other spellings a transcriber writes for one of the caller's own
// dingwords, replacing any it had; an empty list clears them
export const SetDingwordAliasesArgs = z.strictObject({
  dingword: z.string(),
  aliases: z
    .string()
    .trim()
    .min(1)
    .max(MAX_ALIAS_LENGTH)
    .array()
    .max(MAX_ALIASES_PER_DINGWORD),
});

export default new TypedMethod<z.infer<typeof SetDingwordAliasesArgs>, void>(
  "Users.methods.setDingwordAliases",
);
