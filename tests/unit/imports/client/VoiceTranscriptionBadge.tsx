import { Meteor } from "meteor/meteor";
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { assert } from "chai";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import {
  SelfTranscribingBadge,
  selfVoiceTopUpLine,
} from "../../../../imports/client/components/VoiceTranscriptionBadge";
import { lightTheme } from "../../../../imports/client/theme";
import { storeCapability } from "../../../../imports/client/voice/capability";
import type { VoiceTranscriptionStatus } from "../../../../imports/client/voice/useVoiceTranscription";
import useVoiceTranscription, {
  countNewWords,
} from "../../../../imports/client/voice/useVoiceTranscription";
import type { HuntType } from "../../../../imports/lib/models/Hunts";
import Hunts from "../../../../imports/lib/models/Hunts";
import { LoggedIn, stubMeteorUser } from "../../fork/client/loggedIn";

describe("SelfTranscribingBadge", function () {
  beforeEach(function () {
    stubMeteorUser();
  });

  afterEach(function () {
    cleanup();
    sinon.restore();
  });

  const renderBadge = (status: VoiceTranscriptionStatus) => {
    const calls: string[] = [];
    render(
      <ThemeProvider theme={lightTheme}>
        <SelfTranscribingBadge
          status={status}
          onPause={() => calls.push("pause")}
          onResume={() => calls.push("resume")}
        />
      </ThemeProvider>,
      { wrapper: LoggedIn },
    );
    return calls;
  };

  it("explains itself on a click, and pauses or resumes from there", async function () {
    const calls = renderBadge("listening");
    fireEvent.click(
      screen.getByRole("button", { name: "Listening for dingwords" }),
    );
    assert.deepEqual(calls, [], "explaining isn't pausing");
    fireEvent.click(
      await screen.findByRole("button", { name: "Pause for this call" }),
    );
    cleanup();
    const more = renderBadge("paused-by-you");
    fireEvent.click(
      screen.getByRole("button", { name: "Listening for dingwords paused" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Resume listening" }),
    );
    assert.deepEqual([...calls, ...more], ["pause", "resume"]);
  });

  it("is a 24 px target round the same small corner", function () {
    renderBadge("listening");
    const button = screen.getByRole("button");
    const { width, height } = button.getBoundingClientRect();
    assert.isAtLeast(width, 24);
    assert.isAtLeast(height, 24);
    const icon = button.querySelector("span")!.getBoundingClientRect();
    assert.isBelow(icon.width, 24);
  });

  it("shows nothing when transcription isn't on, and explains a busy pause", async function () {
    renderBadge("unavailable");
    assert.isNull(document.querySelector("svg"));
    cleanup();
    renderBadge("paused-busy");
    fireEvent.click(
      screen.getByRole("button", { name: "Not listening for dingwords now" }),
    );
    await waitFor(() =>
      assert.include(
        document.querySelector(".popover")?.textContent,
        "paused while your device is busy",
      ),
    );
  });

  it("stays, muted, when on for the account but not set up here, and says where to set it up", async function () {
    const calls = renderBadge("not-set-up");
    const button = screen.getByRole("button", {
      name: /not listening for dingwords/i,
    });
    fireEvent.click(button);
    const link = await waitFor(() =>
      screen.getByRole("link", { name: "Set up this device" }),
    );
    assert.match(
      link.getAttribute("href") ?? "",
      /^\/users\/.+#set-up-device$/,
    );
    assert.equal(link.getAttribute("target"), "_blank");
    assert.include(
      document.querySelector(".popover")?.textContent,
      "this device isn't set up",
    );
    // Explaining isn't pausing
    assert.deepEqual(calls, []);
  });

  it("says a device that failed in a call needs checking again", async function () {
    renderBadge("failed");
    fireEvent.click(
      screen.getByRole("button", { name: /not listening for dingwords/i }),
    );
    await waitFor(() =>
      screen.getByRole("link", { name: "Check this device again" }),
    );
  });
});

describe("calibration top-up", function () {
  const whisper = () => "whisper";

  it("counts teammates' words not yet read, once there's been a reading", function () {
    assert.equal(
      countNewWords(["Semaphore", "flag", "Vigenère"], ["semaphore"], whisper),
      2,
    );
    assert.equal(countNewWords(["semaphore"], ["semaphore"], whisper), 0);
  });

  it("leaves people who never did a reading, or aren't on whisper, alone", function () {
    assert.equal(countNewWords(["flag"], [], whisper), 0);
    assert.equal(
      countNewWords(["flag"], ["semaphore"], () => "webspeech"),
      0,
    );
  });

  it("says so in the badge's tooltip only when there are some", function () {
    const t = ((_key: string, fallback: string, values?: object) =>
      fallback.replace(
        "{{count}}",
        String((values as { count: number })?.count),
      )) as unknown as Parameters<typeof selfVoiceTopUpLine>[1];
    assert.isUndefined(selfVoiceTopUpLine(0, t));
    assert.include(selfVoiceTopUpLine(3, t), ": 3.");
  });
});

describe("useVoiceTranscription status", function () {
  const key = "voiceDingwords.capability";
  let saved: string | null;
  beforeEach(function () {
    saved = localStorage.getItem(key);
    localStorage.removeItem(key);
    sinon.stub(Meteor, "user").returns({
      _id: "speaker",
      voiceTranscription: true,
    });
    sinon.stub(Hunts, "findOne").returns({
      _id: "hunt",
      allowVoiceDingwords: true,
    } as HuntType);
  });
  afterEach(function () {
    cleanup();
    sinon.restore();
    if (saved === null) localStorage.removeItem(key);
    else localStorage.setItem(key, saved);
  });

  const statusNow = () =>
    renderHook(
      () =>
        useVoiceTranscription({
          huntId: "hunt",
          puzzleId: "puzzle",
          tap: undefined,
          peerId: undefined,
          muted: false,
        }),
      { wrapper: LoggedIn },
    ).result.current.status;

  it("is not set up, rather than unavailable, on a device that hasn't passed", function () {
    assert.equal(statusNow(), "not-set-up");
    storeCapability({
      benchmark: { pass: false, ms: 5000, rtf: 0.45, heard: "" },
    });
    assert.equal(statusNow(), "not-set-up");
  });

  it("is failed on a device a call marked failed", function () {
    storeCapability({
      benchmark: { pass: true, ms: 1500, rtf: 0.14, heard: "" },
      failed: true,
    });
    assert.equal(statusNow(), "failed");
  });

  it("is unavailable when not opted in, whatever the device", function () {
    (Meteor.user as sinon.SinonStub).returns({ _id: "speaker" });
    assert.equal(statusNow(), "unavailable");
  });
});
