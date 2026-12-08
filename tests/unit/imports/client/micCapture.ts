import { assert } from "chai";
import startMicCapture from "../../../../imports/client/voice/micCapture";

describe("startMicCapture", function () {
  this.timeout(10000);

  it("hands over the stream's samples until stopped", async function () {
    const audioContext = new AudioContext();
    // Without a gesture, resuming may never settle
    await Promise.race([
      audioContext.resume(),
      new Promise((resolve) => {
        setTimeout(resolve, 1000);
      }),
    ]);
    if (audioContext.state !== "running") {
      await audioContext.close();
      // The test browser won't start audio without a gesture
      this.skip();
    }
    const oscillator = audioContext.createOscillator();
    const destination = audioContext.createMediaStreamDestination();
    oscillator.connect(destination);
    oscillator.start();

    let received = 0;
    let peak = 0;
    const stop = await startMicCapture(
      { audioContext, localStream: destination.stream },
      (samples) => {
        received += samples.length;
        samples.forEach((x) => {
          peak = Math.max(peak, Math.abs(x));
        });
      },
    );
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
    stop();
    const afterStop = received;
    await new Promise((resolve) => {
      setTimeout(resolve, 300);
    });
    oscillator.stop();
    await audioContext.close();

    assert.isAbove(received, audioContext.sampleRate / 10, "about 0.5 s of it");
    assert.isAbove(peak, 0.1, "the tone, not silence");
    assert.equal(received, afterStop, "nothing after stopping");
  });
});
