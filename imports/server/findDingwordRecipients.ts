import type { Meteor } from "meteor/meteor";
import type { Mongo } from "meteor/mongo";
import {
  dingwordsMatchingMessage,
  SUPPRESS_ALL_DINGWORDS,
} from "../lib/dingwordLogic";
import MeteorUsers from "../lib/models/MeteorUsers";

// Who in the hunt has a dingword in this (normalised) text, and which of
// their words matched, leaving out the words each has muted on this puzzle
// and anyone listed in exclude. extraFilter narrows the users considered
// further (say, to those who opted in to some kind of ding). folded says the
// text was normalised by foldDingwordText (a speech transcript). Checking the
// dingwords flag is up to the caller.
export default async function findDingwordRecipients({
  hunt,
  puzzle,
  normalizedText,
  exclude = [],
  extraFilter = {},
  folded = false,
}: {
  hunt: string;
  puzzle: string;
  normalizedText: string;
  exclude?: string[];
  extraFilter?: Mongo.Selector<Meteor.User>;
  folded?: boolean;
}): Promise<Map<string, string[]>> {
  const excluded = new Set(exclude);
  const recipients = new Map<string, string[]>();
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
    const matches = dingwordsMatchingMessage(normalizedText, u, {
      folded,
    }).filter((word) => !suppressed.has(word));
    if (matches.length > 0) {
      recipients.set(u._id, matches);
    }
  }
  return recipients;
}
