import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import Transcriber from "../../../../imports/client/voice/Transcriber";

// Loads the real model, so it only runs when Meteor.settings.public
// voiceModelTestUrl points at a copy of the bucket's voice model prefix
// (with jfk.f32, JFK's "ask not" line as 16 kHz float samples, beside it)
const baseUrl = (
  Meteor.settings.public as { voiceModelTestUrl?: string } | undefined
)?.voiceModelTestUrl;

(baseUrl ? describe : describe.skip)("Transcriber (real model)", function () {
  this.timeout(120000);

  it("transcribes with the vocabulary prompt", async function () {
    const transcriber = new Transcriber();
    try {
      await transcriber.load(baseUrl!);
      const samples = new Float32Array(
        await (await fetch(`${baseUrl}/jfk.f32`)).arrayBuffer(),
      );
      const { text } = await transcriber.transcribe(
        [samples],
        ["semaphore", "Vigenère"],
      );
      assert.match(text.toLowerCase(), /ask not what your country/);
    } finally {
      transcriber.terminate();
    }
  });
});
