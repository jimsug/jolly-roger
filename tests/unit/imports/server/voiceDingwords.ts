import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import { Random } from "meteor/random";
import { assert } from "chai";
import ChatNotifications from "../../../../imports/lib/models/ChatNotifications";
import FeatureFlags from "../../../../imports/lib/models/FeatureFlags";
import Hunts from "../../../../imports/lib/models/Hunts";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Peers from "../../../../imports/lib/models/mediasoup/Peers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import voiceDingwordVocabulary, {
  VOICE_DINGWORD_VOCABULARY_COLLECTION,
} from "../../../../imports/lib/publications/voiceDingwordVocabulary";
import mediasoupSetPeerTranscribing from "../../../../imports/methods/mediasoupSetPeerTranscribing";
import reportCallSpeech from "../../../../imports/methods/reportCallSpeech";
import setVoiceDingwordSettings from "../../../../imports/methods/setVoiceDingwordSettings";
import voiceDingwordReceivers from "../../../../imports/methods/voiceDingwordReceivers";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import StubSubscription, {
  publishHandler,
} from "../../../lib/StubSubscription";

// Runs the vocabulary publication for a user and returns the stub
// subscription it published to
async function subscribeVocabulary(userId: string, huntId: string) {
  const sub = new StubSubscription(userId);
  await publishHandler(voiceDingwordVocabulary.name).call(sub, { huntId });
  return sub;
}

const rejects = async (fn: () => Promise<unknown>, code: number) => {
  try {
    await fn();
  } catch (error) {
    assert.instanceOf(error, Meteor.Error);
    assert.equal(error.error, code);
    return;
  }
  assert.fail(`expected a ${code}`);
};

describe("voice dingwords", function () {
  this.timeout(30000);

  let huntId: string;
  let puzzleId: string;
  let otherPuzzleId: string;
  // Transcribes their own voice
  let speakerId: string;
  // Wants voice dings for "semaphore" and "Vigenère"
  let listenerId: string;
  // Has the same word but doesn't want voice dings
  let chatOnlyId: string;
  // Wants voice dings for "priya"
  let priyaId: string;

  const newUser = async (
    email: string,
    dingwords: string[],
    extra: Record<string, unknown> = {},
  ) => {
    const userId = await Accounts.createUserAsync({
      email,
      password: "password",
    });
    await MeteorUsers.updateAsync(userId, {
      $set: { displayName: email, hunts: [huntId], dingwords, ...extra },
    });
    return userId;
  };

  const join = (userId: string, fields: Record<string, unknown> = {}) =>
    asUser(userId, () =>
      Peers.insertAsync({
        createdServer: Random.id(),
        hunt: huntId,
        call: puzzleId,
        tab: Random.id(),
        initialPeerState: "active",
        muted: false,
        deafened: false,
        ...fields,
      }),
    );

  const report = (windows: string[], puzzle = puzzleId, as = speakerId) =>
    asUser(as, () =>
      reportCallSpeech.callPromise({ huntId, puzzleId: puzzle, windows }),
    );

  const dingsFor = (userId: string) =>
    ChatNotifications.find({ user: userId }).fetchAsync();

  this.beforeAll(async function () {
    await resetDatabase("voice dingwords");
    const creator = await Accounts.createUserAsync({
      email: "creator@example.com",
      password: "password",
    });
    huntId = await createTestHunt(creator, { allowVoiceDingwords: true });
    speakerId = await newUser("speaker@example.com", ["semaphore", "kakuro"], {
      voiceTranscription: true,
      voiceDingwords: true,
    });
    listenerId = await newUser(
      "listener@example.com",
      ["semaphore", "Vigenère"],
      { voiceDingwords: true },
    );
    chatOnlyId = await newUser("chat@example.com", ["semaphore"]);
    priyaId = await newUser("priya@example.com", ["priya"], {
      voiceDingwords: true,
    });
    const newPuzzle = (title: string) =>
      asUser(creator, () =>
        Puzzles.insertAsync({
          hunt: huntId,
          title,
          tags: [],
          answers: [],
          expectedAnswerCount: 1,
        }),
      );
    puzzleId = await newPuzzle("Flags");
    otherPuzzleId = await newPuzzle("Elsewhere");
  });

  this.beforeEach(async function () {
    await ChatNotifications.collection.rawCollection().deleteMany({});
    await Peers.collection.rawCollection().deleteMany({});
    await FeatureFlags.collection.rawCollection().deleteMany({});
    await Hunts.updateAsync(huntId, { $set: { allowVoiceDingwords: true } });
    await MeteorUsers.updateAsync(speakerId, {
      $set: { voiceTranscription: true },
    });
    await MeteorUsers.updateAsync(
      { _id: { $in: [listenerId, priyaId] } },
      { $set: { voiceDingwords: true }, $unset: { suppressedDingwords: "" } },
      { multi: true },
    );
  });

  describe("setVoiceDingwordSettings", function () {
    it("sets what it's given and leaves the rest alone", async function () {
      const userId = await newUser(`s${Random.id()}@example.com`, []);
      await asUser(userId, () =>
        setVoiceDingwordSettings.callPromise({ voiceDingwords: true }),
      );
      let user = await MeteorUsers.findOneAsync(userId);
      assert.isTrue(user?.voiceDingwords);
      assert.isUndefined(user?.voiceTranscription);

      await asUser(userId, () =>
        setVoiceDingwordSettings.callPromise({
          voiceTranscription: true,
          voiceTranscriptionNudgeDismissed: true,
        }),
      );
      user = await MeteorUsers.findOneAsync(userId);
      assert.isTrue(user?.voiceDingwords);
      assert.isTrue(user?.voiceTranscription);
      assert.isTrue(user?.voiceTranscriptionNudgeDismissed);
    });

    it("drops the badge in any call when transcription is turned off", async function () {
      const peerId = await join(speakerId, { transcribing: true });
      await asUser(speakerId, () =>
        setVoiceDingwordSettings.callPromise({ voiceTranscription: false }),
      );
      assert.isFalse((await Peers.findOneAsync(peerId))?.transcribing);
    });

    it("rejects anything but its own booleans", async function () {
      await rejects(
        () =>
          asUser(speakerId, () =>
            setVoiceDingwordSettings.callPromise({
              voiceDingwords: "yes",
            } as any),
          ),
        400,
      );
      await rejects(
        () =>
          asUser(speakerId, () =>
            setVoiceDingwordSettings.callPromise({ isOffsite: true } as any),
          ),
        400,
      );
    });
  });

  describe("mediasoupSetPeerTranscribing", function () {
    it("lets an opted-in speaker turn it on and anyone turn theirs off", async function () {
      const peerId = await join(speakerId);
      await asUser(speakerId, () =>
        mediasoupSetPeerTranscribing.callPromise({
          peerId,
          transcribing: true,
        }),
      );
      assert.isTrue((await Peers.findOneAsync(peerId))?.transcribing);

      const otherPeer = await join(chatOnlyId, { transcribing: true });
      await asUser(chatOnlyId, () =>
        mediasoupSetPeerTranscribing.callPromise({
          peerId: otherPeer,
          transcribing: false,
        }),
      );
      assert.isFalse((await Peers.findOneAsync(otherPeer))?.transcribing);
    });

    it("won't turn it on without the opt-in, the hunt switch, or for someone else's peer", async function () {
      const chatOnlyPeer = await join(chatOnlyId);
      await rejects(
        () =>
          asUser(chatOnlyId, () =>
            mediasoupSetPeerTranscribing.callPromise({
              peerId: chatOnlyPeer,
              transcribing: true,
            }),
          ),
        403,
      );

      const speakerPeer = await join(speakerId);
      await rejects(
        () =>
          asUser(listenerId, () =>
            mediasoupSetPeerTranscribing.callPromise({
              peerId: speakerPeer,
              transcribing: true,
            }),
          ),
        403,
      );

      await Hunts.updateAsync(huntId, { $set: { allowVoiceDingwords: false } });
      await rejects(
        () =>
          asUser(speakerId, () =>
            mediasoupSetPeerTranscribing.callPromise({
              peerId: speakerPeer,
              transcribing: true,
            }),
          ),
        403,
      );
    });
  });

  describe("reportCallSpeech", function () {
    it("dings people who want voice dings, with the window as the content", async function () {
      await join(speakerId, { transcribing: true });
      await report(["I think the colours are semaphore not maritime flags"]);

      const [ding, ...rest] = await dingsFor(listenerId);
      assert.isEmpty(rest);
      assert.equal(ding?.reason, "voice");
      assert.equal(ding?.sender, speakerId);
      assert.equal(ding?.puzzle, puzzleId);
      assert.deepEqual(ding?.dingwords, ["semaphore"]);
      assert.isUndefined(ding?.message);
      assert.deepEqual(ding?.content, {
        type: "message",
        children: [
          { text: "I think the colours are semaphore not maritime flags" },
        ],
      });
      assert.isEmpty(await dingsFor(chatOnlyId), "didn't opt in");
      assert.isEmpty(await dingsFor(speakerId), "said it themselves");
    });

    it("matches transcripts loosely on accents and apostrophes", async function () {
      await join(speakerId, { transcribing: true });
      await report(["maybe a vigenere with the title", "priya's on it"]);
      assert.deepEqual((await dingsFor(listenerId))[0]?.dingwords, [
        "Vigenère",
      ]);
      assert.deepEqual((await dingsFor(priyaId))[0]?.dingwords, ["priya"]);
    });

    it("skips people in the call, who heard it", async function () {
      await join(speakerId, { transcribing: true });
      await join(listenerId, { muted: true });
      await report(["semaphore"]);
      assert.isEmpty(await dingsFor(listenerId));
    });

    it("honours per-puzzle mutes", async function () {
      await join(speakerId, { transcribing: true });
      await MeteorUsers.updateAsync(listenerId, {
        $set: {
          suppressedDingwords: { [huntId]: { [puzzleId]: ["semaphore"] } },
        },
      });
      await report(["semaphore"]);
      assert.isEmpty(await dingsFor(listenerId));
    });

    it("folds a repeat from the same speaker into the last ding", async function () {
      await join(speakerId, { transcribing: true });
      await report(["first semaphore"]);
      await report(["then a vigenere"]);
      const dings = await dingsFor(listenerId);
      assert.lengthOf(dings, 1);
      assert.sameMembers(dings[0]?.dingwords ?? [], ["semaphore", "Vigenère"]);
      assert.deepEqual(dings[0]?.content.children, [
        { text: "then a vigenere" },
      ]);
    });

    it("refuses speakers who aren't audibly transcribing in that call", async function () {
      // Not in the call
      await rejects(() => report(["semaphore"]), 403);
      // In it without the badge
      const peerId = await join(speakerId);
      await rejects(() => report(["semaphore"]), 403);
      // Muted, or deafened
      await Peers.updateAsync(peerId, {
        $set: { transcribing: true, muted: true },
      });
      await rejects(() => report(["semaphore"]), 403);
      await Peers.updateAsync(peerId, {
        $set: { muted: false, deafened: true },
      });
      await rejects(() => report(["semaphore"]), 403);
      // In a different call
      await Peers.updateAsync(peerId, { $set: { deafened: false } });
      await rejects(() => report(["semaphore"], otherPuzzleId), 403);
      assert.isEmpty(await dingsFor(listenerId));
    });

    it("refuses when the speaker, the hunt or a kill switch says no", async function () {
      await join(speakerId, { transcribing: true });

      await MeteorUsers.updateAsync(speakerId, {
        $set: { voiceTranscription: false },
      });
      await rejects(() => report(["semaphore"]), 403);
      await MeteorUsers.updateAsync(speakerId, {
        $set: { voiceTranscription: true },
      });

      await Hunts.updateAsync(huntId, { $set: { allowVoiceDingwords: false } });
      await rejects(() => report(["semaphore"]), 403);
      await Hunts.updateAsync(huntId, { $set: { allowVoiceDingwords: true } });

      for (const name of ["disable.voice_dingwords", "disable.dingwords"]) {
        await asUser(speakerId, () =>
          FeatureFlags.insertAsync({ name: name as any, type: "on" }),
        );
        await rejects(() => report(["semaphore"]), 403);
        await FeatureFlags.collection.rawCollection().deleteMany({});
      }
      assert.isEmpty(await dingsFor(listenerId));
    });

    it("only takes a few short windows", async function () {
      await join(speakerId, { transcribing: true });
      await rejects(() => report([]), 400);
      await rejects(
        () => report(Array.from({ length: 5 }, () => "semaphore")),
        400,
      );
      await rejects(
        () => report([`semaphore ${"word ".repeat(40)}`.trim()]),
        400,
      );
      await rejects(() => report(["x".repeat(301)]), 400);
      assert.isEmpty(await dingsFor(listenerId));
    });
  });

  describe("voiceDingwordReceivers", function () {
    it("says whether anyone else in the hunt wants voice dings", async function () {
      assert.isTrue(
        await asUser(chatOnlyId, () =>
          voiceDingwordReceivers.callPromise({ huntId }),
        ),
      );
      await MeteorUsers.updateAsync(
        { _id: { $in: [listenerId, priyaId] } },
        { $set: { voiceDingwords: false } },
        { multi: true },
      );
      assert.isTrue(
        await asUser(chatOnlyId, () =>
          voiceDingwordReceivers.callPromise({ huntId }),
        ),
        "the speaker still wants them",
      );
      assert.isFalse(
        await asUser(speakerId, () =>
          voiceDingwordReceivers.callPromise({ huntId }),
        ),
        "nobody but themselves",
      );
      assert.isFalse(
        await asUser(speakerId, () =>
          voiceDingwordReceivers.callPromise({ huntId: Random.id() }),
        ),
        "not a hunt they're in",
      );
    });
  });

  describe("voiceDingwordVocabulary", function () {
    const words = (sub: StubSubscription) =>
      sub.published(VOICE_DINGWORD_VOCABULARY_COLLECTION).get(huntId);

    it("publishes receivers' words without names, leaving out the speaker's own", async function () {
      const sub = await subscribeVocabulary(speakerId, huntId);
      try {
        // "semaphore" is there because the listener has it too, but the
        // speaker's own "kakuro" isn't, and nor is anything of the
        // chat-only member's
        assert.deepEqual(
          [...sub.published(VOICE_DINGWORD_VOCABULARY_COLLECTION).keys()],
          [huntId],
        );
        assert.deepEqual(words(sub), {
          words: ["Vigenère", "priya", "semaphore"],
        });

        await MeteorUsers.updateAsync(priyaId, {
          $set: { voiceDingwords: false },
        });
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
        assert.deepEqual(words(sub), { words: ["Vigenère", "semaphore"] });
      } finally {
        sub.stop();
      }
    });

    it("publishes nothing to members who don't transcribe, or when the hunt says no", async function () {
      const asListener = await subscribeVocabulary(listenerId, huntId);
      assert.isUndefined(words(asListener));

      await Hunts.updateAsync(huntId, { $set: { allowVoiceDingwords: false } });
      const asSpeaker = await subscribeVocabulary(speakerId, huntId);
      assert.isUndefined(words(asSpeaker));
    });
  });
});
