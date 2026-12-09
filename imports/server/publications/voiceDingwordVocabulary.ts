import { check, Match } from "meteor/check";
import type { Meteor } from "meteor/meteor";
import { aliasesFor, foldDingwordText } from "../../lib/dingwordLogic";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Peers from "../../lib/models/mediasoup/Peers";
import voiceDingwordVocabulary, {
  VOICE_DINGWORD_VOCABULARY_COLLECTION,
  vocabularyId,
} from "../../lib/publications/voiceDingwordVocabulary";
import voiceDingwordsAllowed from "../voiceDingwordsAllowed";
import definePublication from "./definePublication";

// Spellings once each, keyed as speech matches them (so "Vigenère" and
// "vigenere" are one), the first spelling of each winning; keys in exclude
// are left out
function dedupe(spellings: Iterable<string>, exclude = new Set<string>()) {
  const seen = new Map<string, string>();
  for (const spelling of spellings) {
    const key = foldDingwordText(spelling);
    if (key !== "" && !exclude.has(key) && !seen.has(key)) {
      seen.set(key, spelling);
    }
  }
  return seen;
}

// Each receiver's own words, longest first, then one from each in turn
export function inTurns(lists: string[][]): string[] {
  const sorted = lists.map((list) =>
    list.toSorted((a, b) => b.length - a.length || a.localeCompare(b)),
  );
  const longest = Math.max(0, ...sorted.map((list) => list.length));
  const out: string[] = [];
  for (let i = 0; i < longest; i++) {
    for (const list of sorted) {
      if (i < list.length) out.push(list[i]!);
    }
  }
  return out;
}

// The gate is checked once, at subscribe time: the client subscribes only
// while its own gate (the same settings) is open, so a change there tears the
// subscription down, and reportCallSpeech checks everything again anyway.
definePublication(voiceDingwordVocabulary, {
  validate(arg) {
    check(arg, { huntId: String, puzzleId: Match.Optional(String) });
    return arg;
  },

  async run({ huntId, puzzleId }) {
    const self = this.userId;
    if (!self) {
      return [];
    }
    const user = await MeteorUsers.findOneAsync(self, {
      projection: { voiceTranscription: 1, hunts: 1 },
    });
    if (
      !user?.voiceTranscription ||
      !user.hunts?.includes(huntId) ||
      !(await voiceDingwordsAllowed(huntId))
    ) {
      return [];
    }

    // Each receiver's dingwords and their aliases, combined into
    // deduplicated lists (the first spelling of each word wins) whenever
    // anyone's change. The aliases are kept apart: they're spellings to
    // match, never to prompt the transcriber with.
    type Receiver = Pick<Meteor.User, "dingwords" | "dingwordAliases">;
    const receivers = new Map<string, Receiver>();
    // Who is in the puzzle's call, by peer
    const inCall = new Map<string, string>();
    let initialising = true;
    const docId = vocabularyId(huntId, puzzleId);
    const vocabulary = () => {
      const callers = new Set(inCall.values());
      const all = [...receivers]
        .filter(([userId]) => !callers.has(userId))
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([, r]) => r);
      const words = dedupe(inTurns(all.map((r) => r.dingwords ?? [])));
      const aliases = dedupe(
        all.flatMap((r) =>
          (r.dingwords ?? []).flatMap((w) => aliasesFor(r, w)),
        ),
        new Set(words.keys()),
      );
      return {
        words: [...words.values()],
        aliases: [...aliases.values()].toSorted(),
      };
    };
    const publish = () => {
      if (!initialising) {
        this.changed(VOICE_DINGWORD_VOCABULARY_COLLECTION, docId, vocabulary());
      }
    };

    const handle = await MeteorUsers.find(
      {
        _id: { $ne: self },
        hunts: huntId,
        voiceDingwords: true,
        "dingwords.0": { $exists: true },
      },
      { projection: { dingwords: 1, dingwordAliases: 1 } },
    ).observeChangesAsync({
      added: (userId, fields) => {
        receivers.set(userId, fields);
        publish();
      },
      changed: (userId, fields) => {
        receivers.set(userId, { ...receivers.get(userId), ...fields });
        publish();
      },
      removed: (userId) => {
        receivers.delete(userId);
        publish();
      },
    });
    const callHandle = puzzleId
      ? await Peers.find(
          { hunt: huntId, call: puzzleId },
          { projection: { createdBy: 1 } },
        ).observeChangesAsync({
          added: (peerId, fields) => {
            if (fields.createdBy) inCall.set(peerId, fields.createdBy);
            publish();
          },
          removed: (peerId) => {
            inCall.delete(peerId);
            publish();
          },
        })
      : undefined;
    initialising = false;
    this.added(VOICE_DINGWORD_VOCABULARY_COLLECTION, docId, vocabulary());
    this.onStop(() => {
      handle.stop();
      callHandle?.stop();
    });
    this.ready();
    return undefined;
  },
});
