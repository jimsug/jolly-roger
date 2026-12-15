import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import {
  benchmark,
  judgePreScreen,
  pickBenchmark,
  storeCapability,
  voiceEngine,
} from "../../../../imports/client/voice/capability";

describe("voice capability", function () {
  describe("judgePreScreen", function () {
    it("wants 8 GB where the browser says, and a GPU or 8 cores", function () {
      assert.isTrue(
        judgePreScreen({ hasWebGpuAdapter: true, cores: 4, memoryGb: 8 }).pass,
      );
      assert.isTrue(
        judgePreScreen({
          hasWebGpuAdapter: false,
          cores: 8,
          memoryGb: undefined,
        }).pass,
      );
      assert.isFalse(
        judgePreScreen({ hasWebGpuAdapter: true, cores: 16, memoryGb: 4 }).pass,
      );
      assert.isFalse(
        judgePreScreen({ hasWebGpuAdapter: false, cores: 4, memoryGb: 8 }).pass,
      );
      assert.isFalse(
        judgePreScreen({
          hasWebGpuAdapter: false,
          cores: undefined,
          memoryGb: undefined,
        }).pass,
      );
    });
  });

  describe("judgePreScreen with the browser's own recognition", function () {
    it("passes a device whisper wouldn't fit on", function () {
      const r = judgePreScreen({
        hasWebGpuAdapter: false,
        cores: 4,
        memoryGb: 4,
        hasLocalSpeech: true,
      });
      assert.isTrue(r.pass);
      assert.include(r.reason, "on the device");
    });
  });

  describe("voiceEngine", function () {
    const key = "voiceDingwords.capability";
    let saved: string | null;
    beforeEach(function () {
      saved = localStorage.getItem(key);
      localStorage.removeItem(key);
    });
    afterEach(function () {
      if (saved === null) localStorage.removeItem(key);
      else localStorage.setItem(key, saved);
    });
    const whisper = (pass: boolean) => ({
      pass,
      ms: 1000,
      rtf: 0.1,
      heard: "",
    });
    const hasRecognition = "SpeechRecognition" in window;

    it("is nothing until a check passed", function () {
      assert.isUndefined(voiceEngine(false));
      storeCapability({ benchmark: whisper(false) });
      assert.isUndefined(voiceEngine(false));
    });

    it("prefers whisper, which also does the voice sample", function () {
      storeCapability({
        benchmark: whisper(true),
        webSpeech: { pass: true, heard: "" },
      });
      assert.equal(voiceEngine(false), "whisper");
      assert.equal(voiceEngine(true), "whisper");
    });

    it("falls back to the browser's recognition, only ungated", function () {
      storeCapability({
        benchmark: whisper(false),
        webSpeech: { pass: true, heard: "" },
      });
      assert.equal(
        voiceEngine(false),
        hasRecognition ? "webspeech" : undefined,
      );
      assert.isUndefined(voiceEngine(true));
    });

    it("is nothing once the device is marked failed", function () {
      storeCapability({ benchmark: whisper(true), failed: true });
      assert.isUndefined(voiceEngine(false));
    });
  });

  describe("pickBenchmark", function () {
    const result = (device: "wasm" | "webgpu", pass: boolean, ms: number) => ({
      pass,
      ms,
      rtf: ms / 11000,
      heard: "",
      device,
    });

    it("keeps the faster device that passed", function () {
      assert.equal(
        pickBenchmark([result("wasm", true, 1300), result("webgpu", true, 400)])
          .device,
        "webgpu",
      );
      assert.equal(
        pickBenchmark([
          result("wasm", true, 1300),
          result("webgpu", false, 400),
        ]).device,
        "wasm",
      );
    });

    it("says why the CPU failed when nothing passed", function () {
      assert.deepEqual(
        pickBenchmark([
          result("wasm", false, 5000),
          result("webgpu", false, 4000),
        ]),
        result("wasm", false, 5000),
      );
    });
  });

  // Loads the real model: see tests/unit/imports/client/transcriber.ts
  const baseUrl = (
    Meteor.settings.public as { voiceModelTestUrl?: string } | undefined
  )?.voiceModelTestUrl;
  (baseUrl ? describe : describe.skip)("benchmark (real model)", function () {
    this.timeout(120000);

    it("times the model on the clip and checks what it heard", async function () {
      const result = await benchmark(baseUrl!);
      assert.match(result.heard.toLowerCase(), /ask not what your country/);
      assert.isTrue(result.pass, `rtf ${result.rtf}`);
    });
  });
});
