import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import {
  benchmark,
  judgePreScreen,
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
