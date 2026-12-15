import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import fbank from "../../../../imports/client/voice/fbank";
import {
  cohortStats,
  dot,
  makeVoiceprint,
  speakerScore,
  unit,
  voicedWindows,
} from "../../../../imports/client/voice/speakerScore";
import Transcriber from "../../../../imports/client/voice/Transcriber";

describe("own-voice gate", function () {
  describe("fbank", function () {
    it("matches Kaldi's filterbank on a known signal", function () {
      // 0.05 s of 440 Hz and 1800 Hz; the reference is kaldi-native-fbank
      // with dither off, mean-normalised, every 8th bin of the first frame
      const samples = Float32Array.from(
        { length: 800 },
        (_, i) =>
          0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000) +
          0.1 * Math.sin((2 * Math.PI * 1800 * i) / 16000),
      );
      const frames = fbank(samples);
      assert.lengthOf(frames, 3);
      const reference = [
        -0.52, -0.144, 0.001, 0.035, -0.1, 0, 0.074, 0.278, 0.509, 0.71,
      ];
      reference.forEach((value, i) => {
        assert.closeTo(frames[0]![i * 8]!, value, 0.01, `bin ${i * 8}`);
      });
    });

    it("has no frames for less than one frame of audio", function () {
      assert.isEmpty(fbank(new Float32Array(399)));
    });
  });

  describe("scoring", function () {
    // Unit vectors in 4 dimensions, standing in for 512
    const v = (...xs: number[]) => unit(xs);
    const cohort = [v(1, 0, 0, 0), v(0, 1, 0, 0), v(1, 1, 0, 0), v(0, 0, 0, 1)];

    it("averages enrolment embeddings into a unit voiceprint", function () {
      const vp = makeVoiceprint([v(0, 0, 1, 0), v(0, 0, 1, 0.2)], cohort);
      assert.closeTo(dot(vp.embedding, vp.embedding), 1, 1e-6);
      assert.isAbove(vp.embedding[2]!, 0.9);
    });

    it("scores the enrolled voice above others once normalised", function () {
      const vp = makeVoiceprint([v(0, 0, 1, 0.1)], cohort);
      const self = speakerScore(vp, v(0, 0.1, 1, 0.1), cohort);
      const other = speakerScore(vp, v(1, 0.2, 0, 0), cohort);
      assert.isAbove(self, other);
    });

    it("takes the cohort voices closest to an embedding", function () {
      const stats = cohortStats(v(1, 0, 0, 0), cohort, 2);
      assert.closeTo(stats.mean, (1 + Math.SQRT1_2) / 2, 1e-6);
    });

    it("keeps only windows that are mostly speech", function () {
      const rate = 16000;
      const loud = Float32Array.from(
        { length: rate * 2 },
        (_, i) => Math.sin(i / 5) * 0.5,
      );
      const quiet = new Float32Array(rate * 2);
      const both = new Float32Array(rate * 4);
      both.set(loud);
      both.set(quiet, rate * 2);
      const windows = voicedWindows(both);
      assert.isAbove(windows.length, 0);
      assert.isBelow(windows.length, voicedWindows(loud).length + 2);
    });
  });

  // Loads the real models: see tests/unit/imports/client/transcriber.ts. The
  // test bucket also holds test/jfk-cuba.f32 (JFK, 1962) and test/fdr.f32
  // (FDR, 1941), 16 kHz float samples, both public domain.
  const baseUrl = (
    Meteor.settings.public as { voiceModelTestUrl?: string } | undefined
  )?.voiceModelTestUrl;
  (baseUrl ? describe : describe.skip)(
    "in the worker (real models)",
    function () {
      this.timeout(180000);

      it("enrols JFK and then drops FDR but not JFK", async function () {
        const samples = async (path: string) =>
          new Float32Array(
            await (await fetch(`${baseUrl}/${path}`)).arrayBuffer(),
          );
        const transcriber = new Transcriber();
        try {
          await transcriber.load(baseUrl!);
          const voiceprint = await transcriber.enrol([
            await samples("jfk.f32"),
          ]);
          const jfk = await samples("test/jfk-cuba.f32");
          const fdr = await samples("test/fdr.f32");
          const both = await transcriber.transcribe(
            [jfk.slice(), fdr.slice()],
            [],
            voiceprint,
          );
          assert.equal(both.dropped, 1, `heard: ${both.text}`);
          const onlyFdr = await transcriber.transcribe([fdr], [], voiceprint);
          assert.equal(onlyFdr.dropped, 1);
          assert.equal(onlyFdr.text, "");
        } finally {
          transcriber.terminate();
        }
      });
    },
  );
});
