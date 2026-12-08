import { check } from "meteor/check";
import type { Meteor } from "meteor/meteor";
import { aliasesFor, normalizeDingwordText } from "../../lib/dingwordLogic";
import MeteorUsers from "../../lib/models/MeteorUsers";
import voiceDingwordVocabulary, {
  VOICE_DINGWORD_VOCABULARY_COLLECTION,
} from "../../lib/publications/voiceDingwordVocabulary";
import voiceDingwordsAllowed from "../voiceDingwordsAllowed";
import definePublication from "./definePublication";

// Spellings once each, keyed as dingwords match, the first spelling of each
// winning; keys in exclude are left out
function dedupe(spellings: Iterable<string>, exclude = new Set<string>()) {
  const seen = new Map<string, string>();
  for (const spelling of spellings) {
    const key = normalizeDingwordText(spelling);
    if (key !== "" && !exclude.has(key) && !seen.has(key)) {
      seen.set(key, spelling);
    }
  }
  return seen;
}

// The gate is checked once, at subscribe time: the client subscribes only
// while its own gate (the same settings) is open, so a change there tears the
// subscription down, and reportCallSpeech checks everything again anyway.
definePublication(voiceDingwordVocabulary, {
  validate(arg) {
    check(arg, { huntId: String });
    return arg;
  },

  async run({ huntId }) {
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
    let initialising = true;
    const vocabulary = () => {
      const all = [...receivers.values()];
      const words = dedupe(all.flatMap((r) => r.dingwords ?? []));
      const aliases = dedupe(
        all.flatMap((r) =>
          (r.dingwords ?? []).flatMap((w) => aliasesFor(r, w)),
        ),
        new Set(words.keys()),
      );
      return {
        words: [...words.values()].toSorted(),
        aliases: [...aliases.values()].toSorted(),
      };
    };
    const publish = () => {
      if (!initialising) {
        this.changed(
          VOICE_DINGWORD_VOCABULARY_COLLECTION,
          huntId,
          vocabulary(),
        );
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
    initialising = false;
    this.added(VOICE_DINGWORD_VOCABULARY_COLLECTION, huntId, vocabulary());
    this.onStop(() => {
      handle.stop();
    });
    this.ready();
    return undefined;
  },
});
