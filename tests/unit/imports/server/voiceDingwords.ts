import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import { Random } from "meteor/random";
import { assert } from "chai";
import { ZodError } from "zod";
import ChatNotifications from "../../../../imports/lib/models/ChatNotifications";
import FeatureFlags from "../../../../imports/lib/models/FeatureFlags";
import Hunts from "../../../../imports/lib/models/Hunts";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Peers from "../../../../imports/lib/models/mediasoup/Peers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import voiceDingwordVocabulary, {
  VOICE_DINGWORD_VOCABULARY_COLLECTION,
  vocabularyId,
} from "../../../../imports/lib/publications/voiceDingwordVocabulary";
import reportCallSpeech from "../../../../imports/methods/reportCallSpeech";
import setDingwordAliases from "../../../../imports/methods/setDingwordAliases";
import setVoiceDingwordSettings from "../../../../imports/methods/setVoiceDingwordSettings";
import voiceDingwordReceivers from "../../../../imports/methods/voiceDingwordReceivers";
import { inTurns } from "../../../../imports/server/publications/voiceDingwordVocabulary";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import StubSubscription, {
  publishHandler,
} from "../../../lib/StubSubscription";

// Runs the vocabulary publication for a user and returns the stub
// subscription it published to
async function subscribeVocabulary(
  userId: string,
  huntId: string,
  puzzleId?: string,
) {
  const sub = new StubSubscription(userId);
  await publishHandler(voiceDingwordVocabulary.name).call(
    sub,
    puzzleId ? { huntId, puzzleId } : { huntId },
  );
  return sub;
}

const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 200);
  });

// Called on the server, a method's bad arguments come back as the ZodError,
// carrying the 400 a client would see
const rejects = async (fn: () => Promise<unknown>, code: number) => {
  try {
    await fn();
  } catch (error) {
    const clientError =
      error instanceof ZodError
        ? (error as ZodError & { sanitizedError?: unknown }).sanitizedError
        : error;
    assert.instanceOf(clientError, Meteor.Error);
    assert.equal(clientError.error, code);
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
      {
        $set: { voiceDingwords: true },
        $unset: { suppressedDingwords: "", dingwordAliases: "" },
      },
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

  describe("reportCallSpeech", function () {
    it("dings people who want voice dings, with the window as the content", async function () {
      await join(speakerId);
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
      await join(speakerId);
      await report(["maybe a vigenere with the title", "priya's on it"]);
      assert.deepEqual((await dingsFor(listenerId))[0]?.dingwords, [
        "Vigenère",
      ]);
      assert.deepEqual((await dingsFor(priyaId))[0]?.dingwords, ["priya"]);
    });

    it("skips people in the call, who heard it", async function () {
      await join(speakerId);
      await join(listenerId, { muted: true });
      await report(["semaphore"]);
      assert.isEmpty(await dingsFor(listenerId));
    });

    it("honours per-puzzle mutes", async function () {
      await join(speakerId);
      await MeteorUsers.updateAsync(listenerId, {
        $set: {
          suppressedDingwords: { [huntId]: { [puzzleId]: ["semaphore"] } },
        },
      });
      await report(["semaphore"]);
      assert.isEmpty(await dingsFor(listenerId));
    });

    it("folds a repeat from the same speaker into the last ding", async function () {
      await join(speakerId);
      await report(["first semaphore"]);
      await report(["then a vigenere"]);
      const dings = await dingsFor(listenerId);
      assert.lengthOf(dings, 1);
      assert.sameMembers(dings[0]?.dingwords ?? [], ["semaphore", "Vigenère"]);
      assert.deepEqual(dings[0]?.content.children, [
        { text: "then a vigenere" },
      ]);
      assert.equal(dings[0]?.count, 2);
    });

    it("refuses speakers who aren't audibly in that call", async function () {
      // Not in the call
      await rejects(() => report(["semaphore"]), 403);
      // Muted, or deafened
      const peerId = await join(speakerId);
      await Peers.updateAsync(peerId, { $set: { muted: true } });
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
      await join(speakerId);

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
      await join(speakerId);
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

  describe("setDingwordAliases", function () {
    const aliasesOf = async (userId: string) =>
      (await MeteorUsers.findOneAsync(userId))?.dingwordAliases;

    it("sets, replaces and clears one dingword's aliases", async function () {
      const set = (dingword: string, aliases: string[]) =>
        asUser(listenerId, () =>
          setDingwordAliases.callPromise({ dingword, aliases }),
        );
      await set("vigenère", [
        "Vision Of The Era",
        "vision of the era",
        "Vigenère",
      ]);
      assert.deepEqual(
        await aliasesOf(listenerId),
        [{ dingword: "Vigenère", aliases: ["vision of the era"] }],
        "lower cased, once each, never the word itself, under its own spelling",
      );

      await set("semaphore", ["74"]);
      await set("Vigenère", ["vision here"]);
      assert.sameDeepMembers((await aliasesOf(listenerId)) ?? [], [
        { dingword: "semaphore", aliases: ["74"] },
        { dingword: "Vigenère", aliases: ["vision here"] },
      ]);

      await set("semaphore", []);
      await set("Vigenère", []);
      assert.isUndefined(await aliasesOf(listenerId));
    });

    it("only takes the caller's own dingwords, and a few short aliases", async function () {
      await rejects(
        () =>
          asUser(listenerId, () =>
            setDingwordAliases.callPromise({
              dingword: "kakuro",
              aliases: ["cockroach"],
            }),
          ),
        400,
      );
      await rejects(
        () =>
          asUser(listenerId, () =>
            setDingwordAliases.callPromise({
              dingword: "semaphore",
              aliases: ["a", "b", "c", "d", "e", "f"],
            }),
          ),
        400,
      );
      await rejects(
        () =>
          asUser(listenerId, () =>
            setDingwordAliases.callPromise({
              dingword: "semaphore",
              aliases: ["x".repeat(41)],
            }),
          ),
        400,
      );
    });

    it("lets speech match a dingword by its aliases", async function () {
      await asUser(listenerId, () =>
        setDingwordAliases.callPromise({
          dingword: "Vigenère",
          aliases: ["vision of the era"],
        }),
      );
      await join(speakerId);
      await report(["maybe a vision of the era with the title as key"]);
      assert.deepEqual((await dingsFor(listenerId))[0]?.dingwords, [
        "Vigenère",
      ]);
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
        assert.sameMembers(words(sub)!.words, [
          "Vigenère",
          "priya",
          "semaphore",
        ]);
        assert.deepEqual(words(sub)!.aliases, []);

        // Aliases come separately, since they're never a prompt
        await asUser(listenerId, () =>
          setDingwordAliases.callPromise({
            dingword: "Vigenère",
            aliases: ["vision of the era"],
          }),
        );
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
        assert.sameMembers(words(sub)!.words, [
          "Vigenère",
          "priya",
          "semaphore",
        ]);
        assert.deepEqual(words(sub)!.aliases, ["vision of the era"]);

        await MeteorUsers.updateAsync(priyaId, {
          $set: { voiceDingwords: false },
        });
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
        assert.sameMembers(words(sub)!.words, ["Vigenère", "semaphore"]);
        assert.deepEqual(words(sub)!.aliases, ["vision of the era"]);
      } finally {
        sub.stop();
      }
    });

    it("leaves out the words of people in the call, while they're in it", async function () {
      const sub = await subscribeVocabulary(speakerId, huntId, puzzleId);
      const callWords = () =>
        sub
          .published(VOICE_DINGWORD_VOCABULARY_COLLECTION)
          .get(vocabularyId(huntId, puzzleId))?.words;
      try {
        assert.sameMembers(callWords(), ["Vigenère", "priya", "semaphore"]);
        const peer = await join(listenerId);
        await settle();
        assert.deepEqual(callWords(), ["priya"]);
        await Peers.collection.rawCollection().deleteOne({ _id: peer });
        await settle();
        assert.sameMembers(callWords(), ["Vigenère", "priya", "semaphore"]);
        // Someone in another puzzle's call still counts
        await asUser(priyaId, () =>
          Peers.insertAsync({
            createdServer: Random.id(),
            hunt: huntId,
            call: otherPuzzleId,
            tab: Random.id(),
            initialPeerState: "active",
            muted: false,
            deafened: false,
          }),
        );
        await settle();
        assert.include(callWords(), "priya");
      } finally {
        sub.stop();
      }
    });

    it("lists a word once however it's accented, and takes turns between people", async function () {
      await MeteorUsers.updateAsync(priyaId, {
        $set: { dingwords: ["priya", "vigenere", "kenken", "nurikabe"] },
      });
      const sub = await subscribeVocabulary(speakerId, huntId);
      try {
        const listed = words(sub)!.words as string[];
        assert.lengthOf(
          listed.filter((w) => w.toLowerCase().startsWith("vigen")),
          1,
        );
        assert.sameMembers(listed, [
          "semaphore",
          "nurikabe",
          "priya",
          "kenken",
          listed.find((w) => w.toLowerCase().startsWith("vigen"))!,
        ]);
      } finally {
        sub.stop();
        await MeteorUsers.updateAsync(priyaId, {
          $set: { dingwords: ["priya"] },
        });
      }
    });

    it("orders each person's longest words first, one from each in turn", function () {
      assert.deepEqual(inTurns([["a", "ccc", "bb", "dddd"], ["xx", "y"], []]), [
        "dddd",
        "xx",
        "ccc",
        "y",
        "bb",
        "a",
      ]);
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
