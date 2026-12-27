import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
} from "@testing-library/react";
import { assert } from "chai";
import sinon from "sinon";
import ReadingCheck from "../../../../imports/client/components/ReadingCheck";
import VoiceSamplePanel from "../../../../imports/client/components/VoiceSamplePanel";
import Transcriber from "../../../../imports/client/voice/Transcriber";
import voiceModelLocation from "../../../../imports/methods/voiceModelLocation";
import voiceSamplePassage from "../../../../imports/methods/voiceSamplePassage";
import { LoggedIn, stubMeteorUser } from "../../fork/client/loggedIn";

const render = (ui: Parameters<typeof rtlRender>[0]) =>
  rtlRender(ui, { wrapper: LoggedIn });

// Reading aloud and recording a voice sample load the model while the
// reader reads. Stopping either before it has loaded (Cancel, or leaving
// its step of setting up the device) mustn't leave the load's rejection
// unhandled.
describe("stopping a reading while the model loads", function () {
  this.timeout(10000);

  let unhandled: unknown[];
  const onUnhandled = (e: PromiseRejectionEvent) => {
    unhandled.push(e.reason);
    e.preventDefault();
  };
  let audioContext: AudioContext;

  beforeEach(function () {
    stubMeteorUser();
    unhandled = [];
    window.addEventListener("unhandledrejection", onUnhandled);
    sinon
      .stub(voiceModelLocation, "callPromise")
      .resolves({ baseUrl: "http://model.invalid" });
    sinon.stub(voiceSamplePassage, "callPromise").resolves(null);
    // A load that only ends when the transcriber is stopped, as a real one
    // still downloading does
    let stopLoading: (error: Error) => void = () => undefined;
    sinon.stub(Transcriber.prototype, "load").callsFake(
      () =>
        new Promise((_resolve, reject) => {
          stopLoading = reject;
        }),
    );
    const terminate = sinon.stub(Transcriber.prototype, "terminate");
    terminate.callsFake(function (this: Transcriber) {
      terminate.wrappedMethod.call(this);
      stopLoading(new Error("Transcriber stopped"));
    });
    // A microphone that's there but silent
    audioContext = new AudioContext();
    sinon
      .stub(navigator.mediaDevices, "getUserMedia")
      .resolves(audioContext.createMediaStreamDestination().stream);
  });

  afterEach(async function () {
    cleanup();
    sinon.restore();
    // Rejections are reported after the microtasks that might handle them
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    window.removeEventListener("unhandledrejection", onUnhandled);
    await audioContext.close();
  });

  const settle = () =>
    new Promise((resolve) => {
      setTimeout(resolve, 100);
    });

  it("is fine to cancel reading your dingwords", async function () {
    render(
      <ReadingCheck mode="own" words={["kakuro"]} promptWords={["kakuro"]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await settle();
    assert.deepEqual(unhandled, []);
    // And it's back to where it started, ready to go again
    assert.exists(screen.getByRole("button", { name: "Start" }));
  });

  it("is fine to leave the step while reading", async function () {
    const { unmount } = render(
      <ReadingCheck mode="own" words={["kakuro"]} promptWords={["kakuro"]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByRole("button", { name: "Cancel" });
    unmount();
    await settle();
    assert.deepEqual(unhandled, []);
  });

  it("is fine to cancel a voice sample", async function () {
    render(
      <VoiceSamplePanel
        onSaved={() => undefined}
        startLabel="Record a voice sample"
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Record a voice sample" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await settle();
    assert.deepEqual(unhandled, []);
  });
});
