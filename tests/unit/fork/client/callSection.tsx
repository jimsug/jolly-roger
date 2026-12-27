import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  within,
} from "@testing-library/react";
import { assert } from "chai";
import type React from "react";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import type { VoiceTranscriptionControls } from "../../../../imports/client/components/fork/call";
import {
  CallVoiceContext,
  PeerActions,
  SelfVoiceBadge,
  SelfVoiceTooltipLines,
  unmutedFirst,
} from "../../../../imports/client/components/fork/call";
import { lightTheme } from "../../../../imports/client/theme";
import type { PeerType } from "../../../../imports/lib/models/mediasoup/Peers";
import { LoggedIn, stubMeteorUser } from "./loggedIn";

const render = (ui: Parameters<typeof rtlRender>[0]) =>
  rtlRender(ui, { wrapper: LoggedIn });

const peer = (id: string, muted: boolean): PeerType => ({
  _id: id,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: `user-${id}`,
  createdServer: "server",
  hunt: "hunt",
  call: "puzzle",
  tab: "tab",
  initialPeerState: muted ? "muted" : "active",
  muted,
  deafened: false,
  deleted: false,
});

const themed = (children: React.ReactNode) => (
  <ThemeProvider theme={lightTheme}>{children}</ThemeProvider>
);

describe("CallSection's fork slots", function () {
  beforeEach(function () {
    stubMeteorUser();
  });

  afterEach(function () {
    cleanup();
    sinon.restore();
  });

  it("lists unmuted callers first, each group in its own order", function () {
    const peers = [
      peer("a", true),
      peer("b", false),
      peer("c", true),
      peer("d", false),
    ];
    assert.deepEqual(
      unmutedFirst(peers).map((p) => p._id),
      ["b", "d", "a", "c"],
    );
    assert.deepEqual(
      peers.map((p) => p._id),
      ["a", "b", "c", "d"],
      "leaves the subscription's list alone",
    );
  });

  it("offers a caller's audio from a click on their face", function () {
    const calls: string[] = [];
    render(
      themed(
        <div style={{ position: "relative", width: 44, height: 44 }}>
          <PeerActions
            peer={peer("a", false)}
            name="Alice"
            locallyMuted={false}
            onToggleLocalMute={() => calls.push("local")}
            onMuteForEveryone={(e) => {
              calls.push(`everyone:${e.type}`);
            }}
          />
        </div>,
      ),
    );
    const face = screen.getByRole("button", { name: "Alice" });
    assert.equal(face.getAttribute("aria-expanded"), "false");
    fireEvent.click(face);
    const popover = screen.getByRole("tooltip");
    fireEvent.click(
      within(popover).getByRole("button", { name: "Mute for everyone…" }),
    );
    assert.deepEqual(calls, ["everyone:click"]);

    fireEvent.click(face);
    fireEvent.click(screen.getByRole("button", { name: "Mute for me" }));
    assert.deepEqual(calls, ["everyone:click", "local"]);
  });

  it("leaves out Mute for everyone once they're muted", function () {
    render(
      themed(
        <PeerActions
          peer={peer("a", true)}
          name="Alice"
          locallyMuted
          onToggleLocalMute={() => undefined}
          onMuteForEveryone={() => undefined}
        />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Alice" }));
    assert.exists(screen.getByRole("button", { name: "Unmute for me" }));
    assert.isNull(screen.queryByRole("button", { name: "Mute for everyone…" }));
  });

  it("shows the user's own transcription from the call's context", function () {
    const voice: VoiceTranscriptionControls = {
      status: "listening",
      newWords: 2,
      pauseForCall: () => undefined,
      resume: () => undefined,
    };
    const { container } = render(
      themed(
        <CallVoiceContext value={voice}>
          <div data-testid="lines">
            <SelfVoiceTooltipLines />
          </div>
          <SelfVoiceBadge />
        </CallVoiceContext>,
      ),
    );
    const lines = screen.getByTestId("lines").querySelectorAll("div");
    assert.lengthOf(lines, 2);
    assert.include(lines[0]!.textContent, "listening for teammates' dingwords");
    assert.include(lines[1]!.textContent, "2");
    assert.exists(
      within(container).getByRole("button", {
        name: "Listening for dingwords",
      }),
    );

    cleanup();
    const without = render(
      themed(
        <div data-testid="lines">
          <SelfVoiceTooltipLines />
          <SelfVoiceBadge />
        </div>,
      ),
    );
    assert.equal(without.getByTestId("lines").innerHTML, "");
  });
});
