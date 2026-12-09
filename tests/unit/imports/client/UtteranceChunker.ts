import { assert } from "chai";
import UtteranceChunker, {
  resample,
} from "../../../../imports/client/voice/UtteranceChunker";

describe("UtteranceChunker", function () {
  const RATE = 48000;
  const tone = (s: number, level = 0.1) =>
    Float32Array.from({ length: Math.round(RATE * s) }, (_, i) =>
      i % 2 === 0 ? level : -level,
    );
  const quiet = (s: number) => new Float32Array(Math.round(RATE * s));

  const run = (...parts: Float32Array[]) => {
    const out: Float32Array[] = [];
    const chunker = new UtteranceChunker(RATE, (audio) => out.push(audio));
    parts.forEach((p) => chunker.push(p));
    return { out, chunker };
  };

  it("cuts an utterance after enough quiet, resampled to 16 kHz with a little lead-in", function () {
    const { out } = run(quiet(1), tone(1), quiet(1));
    assert.lengthOf(out, 1);
    // 1 s of speech, 0.2 s before it and the 0.6 s of quiet that ended it
    assert.closeTo(out[0]!.length / 16000, 1.8, 0.05);
  });

  it("ignores blips, and keeps a short pause inside one utterance", function () {
    assert.isEmpty(run(tone(0.1), quiet(1)).out);
    // A "yeah" is dropped; a word said on its own isn't
    assert.isEmpty(run(tone(0.4), quiet(1)).out);
    assert.lengthOf(run(tone(0.6), quiet(1)).out, 1);
    assert.lengthOf(run(tone(1), quiet(0.3), tone(1), quiet(1)).out, 1);
  });

  it("caps an utterance's length, and finishes one on demand", function () {
    assert.lengthOf(run(tone(31)).out, 2);
    const { out, chunker } = run(tone(1));
    assert.isEmpty(out);
    chunker.finish();
    assert.lengthOf(out, 1);
  });

  it("resamples by averaging", function () {
    assert.deepEqual(
      [...resample(new Float32Array([1, 2, 3, 4, 5, 6]), 48000)],
      [2, 5],
    );
  });
});
