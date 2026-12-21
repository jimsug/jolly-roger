import { z } from "zod";
import { foreignKey, nonEmptyString } from "../typedModel/customTypes";
import { Url } from "../typedModel/regexes";

// A board on the board service (Settings "board.service"): the service's id
// for it and the page to embed. A hunt's board has a hidden whiteboard puzzle
// (chatPuzzle) whose chat holds its comments and whose call is the board's; a
// puzzle's board uses the puzzle's own. Spread into upstream's provider union
// in ../models/Documents, where the fork also makes `puzzle` optional for a
// document that belongs to the hunt as a whole.
export const BoardDocumentProvider = z.object({
  provider: z.literal("board"),
  value: z.object({
    id: nonEmptyString,
    url: z.string().regex(Url),
    chatPuzzle: foreignKey.optional(),
  }),
});

export const forkDocumentProviders = [BoardDocumentProvider] as const;

// The shape of upstream's Google provider, which the fork's document cache
// stores too (imports/server/models/CachedDocuments)
export const GoogleDocumentProvider = z.object({
  provider: z.literal("google"),
  value: z.object({
    type: z.enum(["spreadsheet", "document"]),
    id: nonEmptyString,
    folder: nonEmptyString.optional(),
  }),
});
