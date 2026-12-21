import { z } from "zod";
import { nonEmptyString } from "../typedModel/customTypes";

// The fork's user fields: typed here by declaration merging, and spread into
// upstream's schema in ../models/User
declare module "meteor/meteor" {
  namespace Meteor {
    interface User {
      // How dingwords match: set for "prefix" (Match word starts, so "logic"
      // dings on "logician"), unset or false for "word" (Match whole words).
      dingwordsOpenMatch?: boolean;
      // Dingwords muted per puzzle: hunt id -> puzzle id -> words (or the
      // SUPPRESS_ALL_DINGWORDS sentinel for every dingword on that puzzle).
      suppressedDingwords?: Record<string, Record<string, string[]>>;
      // Hunting remotely: puzzles that need someone on site sort below the
      // rest of their group for this user
      isOffsite?: boolean;
      // Whether new whiteboard comments on the cards of puzzles the user is
      // on or has bookmarked notify them. Unset means they do.
      boardCommentNotifications?: boolean;
      // Voice dingwords (docs/voice-dingwords.md), all unset meaning off:
      // whether this user's own speech in puzzle calls may be transcribed on
      // their device, whether they want dings when someone says one of their
      // dingwords in a call, and whether they've said not to be asked about
      // the first again.
      voiceTranscription?: boolean;
      voiceDingwords?: boolean;
      voiceTranscriptionNudgeDismissed?: boolean;
      // Other spellings a transcriber writes for some of this user's
      // dingwords ("shavon" for Siobhan), matched in speech only. A list
      // rather than a map, since a dingword can hold a dot.
      dingwordAliases?: { dingword: string; aliases: string[] }[];
      // An account Jolly Roger made for a service (the board service), not a
      // person: kept off profile lists and member counts
      serviceAccount?: boolean;
    }
  }
}

export const forkUserFields = {
  dingwordsOpenMatch: z.boolean().optional(),
  suppressedDingwords: z
    .record(z.string(), z.record(z.string(), nonEmptyString.array()))
    .optional(),
  isOffsite: z.boolean().optional(),
  boardCommentNotifications: z.boolean().optional(),
  voiceTranscription: z.boolean().optional(),
  voiceDingwords: z.boolean().optional(),
  voiceTranscriptionNudgeDismissed: z.boolean().optional(),
  dingwordAliases: z
    .object({ dingword: nonEmptyString, aliases: nonEmptyString.array() })
    .array()
    .optional(),
  serviceAccount: z.boolean().optional(),
};

export type PendingEnrollment = {
  email?: string;
  when?: Date;
};

// The enrollment record Meteor keeps on a user who has been invited but has
// not yet finished creating their account. `services` is untyped in Meteor's
// declarations, so narrow it here in one place.
export function pendingEnrollment(user: {
  services?: unknown;
}): PendingEnrollment | undefined {
  const services = user.services as
    | { password?: { enroll?: PendingEnrollment } }
    | undefined;
  return services?.password?.enroll;
}
