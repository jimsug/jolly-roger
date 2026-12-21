import type { Meteor } from "meteor/meteor";
import type { Mongo } from "meteor/mongo";
import {
  dingwordsMatchingMessage,
  SUPPRESS_ALL_DINGWORDS,
} from "../lib/fork/dingwordMatch";
import MeteorUsers from "../lib/models/MeteorUsers";

type RecipientOptions = {
  hunt: string;
  puzzle: string;
  exclude?: string[];
  extraFilter?: Mongo.Selector<Meteor.User>;
  folded?: boolean;
};

// Who in the hunt has a dingword in this (normalised) text, and which of
// their words matched, leaving out the words each has muted on this puzzle
// and anyone listed in exclude. extraFilter narrows the users considered
// further (say, to those who opted in to some kind of ding). folded says the
// text was normalised by foldDingwordText (a speech transcript). Checking the
// dingwords flag is up to the caller.
export default async function findDingwordRecipients({
  normalizedText,
  ...options
}: RecipientOptions & { normalizedText: string }): Promise<
  Map<string, string[]>
> {
  const [recipients] = await findDingwordRecipientsForEach({
    ...options,
    normalizedTexts: [normalizedText],
  });
  return recipients!;
}

// The same for several texts at once, in one pass over the hunt's members:
// one map per text, in order
export async function findDingwordRecipientsForEach({
  hunt,
  puzzle,
  normalizedTexts,
  exclude = [],
  extraFilter = {},
  folded = false,
}: RecipientOptions & { normalizedTexts: string[] }): Promise<
  Map<string, string[]>[]
> {
  const excluded = new Set(exclude);
  const recipients = normalizedTexts.map(() => new Map<string, string[]>());
  for await (const u of MeteorUsers.find(
    {
      ...extraFilter,
      hunts: hunt,
      "dingwords.0": { $exists: true },
    },
    {
      projection: {
        _id: 1,
        dingwords: 1,
        dingwordsOpenMatch: 1,
        dingwordAliases: 1,
        // Only this puzzle's mutes (Random ids have no dots to split on)
        [`suppressedDingwords.${hunt}.${puzzle}`]: 1,
      },
    },
  )) {
    if (excluded.has(u._id)) {
      continue;
    }

    // Leave out the words the user has muted on this puzzle. A set, so the
    // filter costs the matches plus the mutes, not their product.
    const suppressed = new Set(u.suppressedDingwords?.[hunt]?.[puzzle]);
    if (suppressed.has(SUPPRESS_ALL_DINGWORDS)) {
      continue;
    }
    normalizedTexts.forEach((text, i) => {
      const matches = dingwordsMatchingMessage(text, u, { folded }).filter(
        (word) => !suppressed.has(word),
      );
      if (matches.length > 0) {
        recipients[i]!.set(u._id, matches);
      }
    });
  }
  return recipients;
}
