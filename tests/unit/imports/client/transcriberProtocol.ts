import { assert } from "chai";
import {
  joinUtterances,
  TRANSCRIBER_SAMPLE_RATE,
  UTTERANCE_GAP_SECONDS,
  vocabularyPrompt,
} from "../../../../imports/client/voice/transcriberProtocol";

describe("transcriberProtocol", function () {
  describe("joinUtterances", function () {
    it("joins utterances with a short silence between each", function () {
      const gap = TRANSCRIBER_SAMPLE_RATE * UTTERANCE_GAP_SECONDS;
      const joined = joinUtterances([
        new Float32Array([1, 1]),
        new Float32Array([2]),
      ]);
      assert.equal(joined.length, 3 + gap);
      assert.deepEqual([...joined.subarray(0, 2)], [1, 1]);
      assert.isTrue(joined.subarray(2, 2 + gap).every((x) => x === 0));
      assert.equal(joined[2 + gap], 2);
      assert.equal(joinUtterances([]).length, 0);
    });
  });

  describe("vocabularyPrompt", function () {
    // One token per character, near enough for testing the cut
    const chars = (text: string) => text.length;

    it("lists the words, longest first", function () {
      assert.equal(
        vocabularyPrompt(["meta", "semaphore", "flag"], chars),
        " semaphore, flag, meta.",
      );
      assert.equal(vocabularyPrompt([], chars), "");
    });

    it("drops words that don't fit, keeping the long ones", function () {
      assert.equal(
        vocabularyPrompt(["meta", "semaphore", "slitherlink"], chars, 25),
        " slitherlink, semaphore.",
      );
    });
  });
});
