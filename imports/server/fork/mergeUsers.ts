import type { Meteor } from "meteor/meteor";
import { normalizeDingwordText } from "../../lib/fork/dingwordMatch";
import ChatMessages from "../../lib/models/ChatMessages";
import MeteorUsers from "../../lib/models/MeteorUsers";
import PuzzleInterests from "../../lib/models/PuzzleInterests";
import PuzzleNotifications from "../../lib/models/PuzzleNotifications";
import UserStatuses from "../../lib/models/UserStatuses";
import CachedDocuments from "../models/CachedDocuments";

// The fork's part of merging one account into another (../jobs/mergeUsers)

// Models whose createdBy and updatedBy move over with upstream's
export const FORK_MODELS_WITH_COMMON: {
  collection: { rawCollection(): any };
}[] = [
  // No longer withCommon, but rows from earlier versions still carry
  // createdBy and updatedBy.
  CachedDocuments,
  PuzzleNotifications,
];

type FKUpdateFn = (
  sourceUser: string,
  targetUser: string,
  signal: AbortSignal,
) => Promise<void>;

type ReassignUniqueFK = (
  collection: { rawCollection(): any },
  field: string,
  sourceUser: string,
  targetUser: string,
  signal: AbortSignal,
) => Promise<void>;

// The fork's extra foreign key updates, keyed by model as upstream's are.
// Upstream's reassignUniqueFK is passed in, so the two modules don't import
// each other.
export function forkFkUpdates(
  reassignUniqueFK: ReassignUniqueFK,
): [{ name: string }, FKUpdateFn][] {
  return [
    [
      PuzzleNotifications,
      async (source) => {
        await PuzzleNotifications.collection
          .rawCollection()
          .deleteMany({ user: source });
      },
    ],
    [
      UserStatuses,
      async (source) => {
        // Presence describes the source account's sessions, which the merge
        // has just ended. Carrying the rows over could show the target as
        // online from a session that no longer exists, so they go.
        await UserStatuses.collection
          .rawCollection()
          .deleteMany({ user: source });
      },
    ],
    [
      PuzzleInterests,
      async (source, target, signal) => {
        // createdBy is the voter here and part of a unique index, so it
        // can't be bulk-updated like the other withCommon models.
        await reassignUniqueFK(
          PuzzleInterests.collection,
          "createdBy",
          source,
          target,
          signal,
        );
        await PuzzleInterests.collection
          .rawCollection()
          .updateMany({ updatedBy: source }, { $set: { updatedBy: target } });
      },
    ],
  ];
}

// The fork's user fields, and the one chat field upstream doesn't know,
// carried from the source account to the target
export async function mergeForkUserFields(
  source: Meteor.User,
  targetUser: string,
) {
  // Who resolved a board comment thread
  await ChatMessages.collection
    .rawCollection()
    .updateMany(
      { "comment.resolvedBy": source._id },
      { $set: { "comment.resolvedBy": targetUser } },
    );

  // Each set if not present on target
  for (const field of [
    "dingwordsOpenMatch",
    "boardCommentNotifications",
    "voiceTranscription",
    "voiceDingwords",
    "voiceTranscriptionNudgeDismissed",
  ] as const) {
    if (source[field] !== undefined) {
      await MeteorUsers.updateAsync(
        { _id: targetUser, [field]: { $exists: false } },
        { $set: { [field]: source[field] } },
      );
    }
  }

  // Dingword aliases: union per dingword
  if (source.dingwordAliases?.length) {
    const target = await MeteorUsers.findOneAsync(targetUser, {
      projection: { dingwordAliases: 1 },
    });
    // Keyed as dingwords match (case and spacing aside), keeping the target's
    // spelling of each
    const merged = new Map<
      string,
      { dingword: string; aliases: Set<string> }
    >();
    for (const { dingword, aliases } of [
      ...(target?.dingwordAliases ?? []),
      ...source.dingwordAliases,
    ]) {
      const key = normalizeDingwordText(dingword);
      const entry = merged.get(key) ?? {
        dingword,
        aliases: new Set<string>(),
      };
      aliases.forEach((alias) => entry.aliases.add(alias));
      merged.set(key, entry);
    }
    await MeteorUsers.updateAsync(targetUser, {
      $set: {
        dingwordAliases: [...merged.values()].map(({ dingword, aliases }) => ({
          dingword,
          aliases: [...aliases],
        })),
      },
    });
  }

  // Per-puzzle dingword mutes: union per hunt and puzzle
  for (const [huntId, puzzles] of Object.entries(
    source.suppressedDingwords ?? {},
  )) {
    for (const [puzzleId, words] of Object.entries(puzzles)) {
      if (words.length > 0) {
        await MeteorUsers.updateAsync(targetUser, {
          $addToSet: {
            [`suppressedDingwords.${huntId}.${puzzleId}`]: { $each: words },
          },
        });
      }
    }
  }
}
