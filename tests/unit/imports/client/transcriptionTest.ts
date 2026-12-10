import { assert } from "chai";
import {
  micLevel,
  testOutcome,
} from "../../../../imports/client/voice/transcriptionTest";

describe("transcription test", function () {
  const vocabulary = { words: ["semaphore", "Siobhan"], aliases: ["shavon"] };

  it("shows what would be sent, and which words might ding", function () {
    const outcome = testOutcome(
      "okay I think the colours are semaphore not maritime flags",
      vocabulary,
      [],
    );
    assert.deepEqual(outcome.mightDing, ["semaphore"]);
    assert.lengthOf(outcome.wouldSend, 1);
    assert.include(outcome.wouldSend[0], "semaphore");
  });

  it("applies the speaker's rewrites first, as a call does", function () {
    const outcome = testOutcome("ask shavan about it", vocabulary, [
      { heard: "shavan", word: "Siobhan" },
    ]);
    assert.equal(outcome.text, "ask Siobhan about it");
    assert.deepEqual(outcome.mightDing, ["Siobhan"]);
  });

  it("counts an alias, and sends nothing when no word is near", function () {
    assert.deepEqual(testOutcome("did shavon call", vocabulary, []).mightDing, [
      "shavon",
    ]);
    const quiet = testOutcome("nothing to see here", vocabulary, []);
    assert.isEmpty(quiet.mightDing);
    assert.isEmpty(quiet.wouldSend);
  });

  it("meters the microphone between nothing and full", function () {
    assert.equal(micLevel(new Float32Array(0)), 0);
    assert.equal(micLevel(new Float32Array(100)), 0);
    assert.closeTo(micLevel(new Float32Array(100).fill(0.05)), 0.4, 1e-6);
    assert.equal(micLevel(new Float32Array(100).fill(0.5)), 1);
  });
});
