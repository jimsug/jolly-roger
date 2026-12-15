import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import { ThemeProvider } from "styled-components";
import {
  SelfTranscribingBadge,
  selfVoiceTopUpLine,
} from "../../../../imports/client/components/VoiceTranscriptionBadge";
import { lightTheme } from "../../../../imports/client/theme";
import type { VoiceTranscriptionStatus } from "../../../../imports/client/voice/useVoiceTranscription";
import { countNewWords } from "../../../../imports/client/voice/useVoiceTranscription";

describe("SelfTranscribingBadge", function () {
  afterEach(function () {
    cleanup();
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
    );
    return calls;
  };

  it("pauses while listening and resumes when paused by you", function () {
    const calls = renderBadge("listening");
    fireEvent.click(screen.getByRole("button", { name: /pause listening/i }));
    cleanup();
    const more = renderBadge("paused-by-you");
    fireEvent.click(screen.getByRole("button", { name: /resume listening/i }));
    assert.deepEqual([...calls, ...more], ["pause", "resume"]);
  });

  it("shows nothing when transcription isn't available, and no button when the device is busy", function () {
    renderBadge("unavailable");
    assert.isNull(document.querySelector("svg"));
    cleanup();
    renderBadge("paused-busy");
    assert.isNotNull(document.querySelector("svg"));
    assert.isNull(screen.queryByRole("button"));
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
