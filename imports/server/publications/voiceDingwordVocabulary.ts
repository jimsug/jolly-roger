import { check } from "meteor/check";
import { normalizeDingwordText } from "../../lib/dingwordLogic";
import MeteorUsers from "../../lib/models/MeteorUsers";
import voiceDingwordVocabulary, {
  VOICE_DINGWORD_VOCABULARY_COLLECTION,
} from "../../lib/publications/voiceDingwordVocabulary";
import voiceDingwordsAllowed from "../voiceDingwordsAllowed";
import definePublication from "./definePublication";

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

    // Each receiver's words, combined into one deduplicated list (the first
    // spelling of each word wins) whenever anyone's change
    const wordsByUser = new Map<string, string[]>();
    let initialising = true;
    const vocabulary = () => {
      const words = new Map<string, string>();
      for (const userWords of wordsByUser.values()) {
        for (const word of userWords) {
          const key = normalizeDingwordText(word);
          if (key !== "" && !words.has(key)) {
            words.set(key, word);
          }
        }
      }
      return [...words.values()].toSorted();
    };
    const publish = () => {
      if (!initialising) {
        this.changed(VOICE_DINGWORD_VOCABULARY_COLLECTION, huntId, {
          words: vocabulary(),
        });
      }
    };

    const handle = await MeteorUsers.find(
      {
        _id: { $ne: self },
        hunts: huntId,
        voiceDingwords: true,
        "dingwords.0": { $exists: true },
      },
      { projection: { dingwords: 1 } },
    ).observeChangesAsync({
      added: (userId, fields) => {
        wordsByUser.set(userId, fields.dingwords ?? []);
        publish();
      },
      changed: (userId, fields) => {
        if (fields.dingwords !== undefined) {
          wordsByUser.set(userId, fields.dingwords ?? []);
          publish();
        }
      },
      removed: (userId) => {
        wordsByUser.delete(userId);
        publish();
      },
    });
    initialising = false;
    this.added(VOICE_DINGWORD_VOCABULARY_COLLECTION, huntId, {
      words: vocabulary(),
    });
    this.onStop(() => {
      handle.stop();
    });
    this.ready();
    return undefined;
  },
});
