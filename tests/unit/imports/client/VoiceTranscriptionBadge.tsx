import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import { ThemeProvider } from "styled-components";
import { SelfTranscribingBadge } from "../../../../imports/client/components/VoiceTranscriptionBadge";
import { lightTheme } from "../../../../imports/client/theme";
import type { VoiceTranscriptionStatus } from "../../../../imports/client/voice/useVoiceTranscription";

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
