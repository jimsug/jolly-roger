import { Meteor } from "meteor/meteor";
import { Random } from "meteor/random";
import { assert } from "chai";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Peers from "../../../../imports/lib/models/mediasoup/Peers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import reportCallSpeech from "../../../../imports/methods/reportCallSpeech";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";

// How reportCallSpeech copes with a full call of speakers in a big hunt.
// Opt-in, since it's a measurement: run with {"voiceLoadTest": true} in the
// settings.
const enabled = !!(Meteor.settings as { voiceLoadTest?: boolean })
  .voiceLoadTest;

(enabled ? describe : describe.skip)("voice dingword load", function () {
  this.timeout(600000);

  const MEMBERS = 300;
  const RECEIVERS = 100;
  const SPEAKERS = 8;
  const REPORTS_EACH = 3;

  it("handles a full call of speakers reporting at the rate limit", async function () {
    await resetDatabase("voice dingword load");
    const creator = Random.id();
    const huntId = await createTestHunt(creator, { allowVoiceDingwords: true });
    const puzzleId = await asUser(creator, () =>
      Puzzles.insertAsync({
        hunt: huntId,
        title: "Load",
        tags: [],
        answers: [],
        expectedAnswerCount: 1,
      }),
    );

    // Members straight into the users collection: creating 300 accounts
    // properly takes minutes and tests nothing here
    const words = [
      "semaphore",
      "kakuro",
      "nonogram",
      "braille",
      "cryptic",
      "meta",
      "morse code",
      "anagram",
    ];
    const members = Array.from({ length: MEMBERS }, (_, i) => ({
      _id: Random.id(),
      createdAt: new Date(),
      displayName: `Member ${i}`,
      hunts: [huntId],
      dingwords: [
        ...Array.from({ length: 4 }, (__, j) => `word${i}x${j}`),
        words[i % words.length]!,
      ],
      ...(i < RECEIVERS ? { voiceDingwords: true } : {}),
      ...(i >= MEMBERS - SPEAKERS ? { voiceTranscription: true } : {}),
    }));
    await MeteorUsers.rawCollection().insertMany(members);
    const speakers = members.slice(-SPEAKERS).map((m) => m._id);
    for (const speaker of speakers) {
      await asUser(speaker, () =>
        Peers.insertAsync({
          createdServer: Random.id(),
          hunt: huntId,
          call: puzzleId,
          tab: Random.id(),
          initialPeerState: "active",
          muted: false,
          deafened: false,
        }),
      );
    }

    const windows = [
      "I think it's semaphore, look at the arms",
      "no wait that one's a kakuro grid",
      "could the meta be morse code though",
      "the braille dots in the corner spell something",
    ];
    const times: number[] = [];
    const start = performance.now();
    await Promise.all(
      speakers.map((speaker) =>
        asUser(speaker, async () => {
          for (let i = 0; i < REPORTS_EACH; i++) {
            const t0 = performance.now();
            await reportCallSpeech.callPromise({
              huntId,
              puzzleId,
              windows,
            });
            times.push(performance.now() - t0);
          }
        }),
      ),
    );
    const total = performance.now() - start;
    const sorted = times.toSorted((a, b) => a - b);
    const pct = (q: number) =>
      sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!;
    // oxlint-disable-next-line no-console -- this test exists to print its numbers
    console.log(
      `voice load: ${times.length} reports from ${SPEAKERS} speakers, ${MEMBERS} members (${RECEIVERS} receiving): p50 ${pct(0.5).toFixed(0)} ms, p90 ${pct(0.9).toFixed(0)} ms, max ${pct(1).toFixed(0)} ms, all in ${total.toFixed(0)} ms`,
    );
    assert.lengthOf(times, SPEAKERS * REPORTS_EACH);
  });
});
