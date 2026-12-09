import { assert } from "chai";
import {
  joinUtterances,
  MAX_DECODE_TOKENS,
  maxNewTokens,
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
    // Tokens as whisper would count them: a word's band is set here, and a
    // whole prompt is one token per character, near enough to test the cut
    const counter = (bands: Record<string, number>) => (text: string) =>
      bands[text.trim()] ?? text.length;

    it("puts the words whisper finds rarest first, otherwise in the order given", function () {
      assert.equal(
        vocabularyPrompt(
          ["flag", "meta", "priya", "semaphore", "kakuro"],
          counter({ flag: 1, meta: 1, priya: 2, semaphore: 3, kakuro: 4 }),
        ),
        " semaphore, kakuro, priya, flag, meta.",
      );
      assert.equal(vocabularyPrompt([], counter({})), "");
    });

    it("leaves out what doesn't fit, everyday words first", function () {
      assert.equal(
        vocabularyPrompt(
          ["flag", "slitherlink", "semaphore", "meta"],
          counter({ flag: 1, meta: 1, slitherlink: 3, semaphore: 3 }),
          30,
        ),
        " slitherlink, semaphore, flag.",
      );
    });
  });

  describe("maxNewTokens", function () {
    it("allows about six tokens a second, up to whisper's limit", function () {
      assert.equal(maxNewTokens(TRANSCRIBER_SAMPLE_RATE * 3), 28);
      assert.equal(maxNewTokens(0), 10);
      assert.equal(
        maxNewTokens(TRANSCRIBER_SAMPLE_RATE * 60),
        MAX_DECODE_TOKENS,
      );
    });
  });
});
