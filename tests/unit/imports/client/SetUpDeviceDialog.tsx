import { Meteor } from "meteor/meteor";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { assert } from "chai";
import sinon from "sinon";
import SetUpDeviceDialog from "../../../../imports/client/components/SetUpDeviceDialog";
import VoiceDingsReceiveSettings from "../../../../imports/client/components/VoiceDingsReceiveSettings";
import VoiceTranscriptionSettings from "../../../../imports/client/components/VoiceTranscriptionSettings";
import { storeCapability } from "../../../../imports/client/voice/capability";
import {
  deviceChecks,
  resetDeviceCheck,
} from "../../../../imports/client/voice/useDeviceCheck";
import setVoiceDingwordSettings from "../../../../imports/methods/setVoiceDingwordSettings";
import { LoggedIn } from "../../fork/client/loggedIn";

const KEY = "voiceDingwords.capability";
const passed = {
  pass: true,
  ms: 1500,
  rtf: 0.14,
  heard: "",
  device: "wasm" as const,
};
const SWITCH = "Listen for teammates' dingwords when I talk";

describe("setting up a device for voice dingwords", function () {
  let saved: string | null;
  beforeEach(function () {
    saved = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    resetDeviceCheck();
  });
  afterEach(function () {
    cleanup();
    sinon.restore();
    resetDeviceCheck();
    if (saved === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, saved);
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  });

  describe("the dialog", function () {
    const renderDialog = (startAt: "check" | "try" = "check") =>
      render(
        <SetUpDeviceDialog
          show
          onHide={() => undefined}
          startAt={startAt}
          onCheck={() => undefined}
          transcribing
          ownWords={[]}
          ownAliases={[]}
          hunts={[]}
          huntId={undefined}
          onChooseHunt={() => undefined}
          huntWords={[]}
          calibration={{ rewrites: [], calibrated: [] }}
          voiceprint={undefined}
          onLocalChange={() => undefined}
        />,
      );
    const step = (title: string) =>
      screen.getByRole("button", { name: new RegExp(`^${title}`) });
    const active = () =>
      document.querySelector('[aria-current="step"]')?.textContent ?? "";

    it("only lets you on past the check once it passes", function () {
      renderDialog();
      const dialog = screen.getByRole("dialog");
      assert.include(active(), "Check it's fast enough");
      assert.isTrue(
        within(dialog)
          .getByRole("button", { name: "Next" })
          .hasAttribute("disabled"),
      );
      for (const title of ["Try it", "Read your dingwords", "Only my voice"]) {
        assert.isTrue(step(title).hasAttribute("disabled"), title);
      }
      assert.include(dialog.textContent, "This needs the check to pass first.");

      act(() => storeCapability({ benchmark: passed }));
      assert.include(within(dialog).getByRole("status").textContent, "Ready");
      fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
      assert.include(active(), "Try it");
    });

    it("runs a step's microphone only while it's showing", function () {
      storeCapability({ benchmark: passed });
      renderDialog("try");
      const dialog = screen.getByRole("dialog");
      assert.include(active(), "Try it");
      assert.exists(within(dialog).getByRole("button", { name: "Start" }));
      fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
      assert.include(active(), "Read your dingwords");
      // The try step's panel, and whatever it ran, is gone
      assert.notInclude(dialog.textContent, "It listens for your dingwords");
      assert.include(dialog.textContent, "You have no dingwords to read yet.");
      fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
      assert.include(active(), "Only my voice");
      assert.exists(
        within(dialog).getByRole("button", { name: "Record a voice sample" }),
      );
      // The last step closes rather than going on
      assert.exists(within(dialog).getByRole("button", { name: "Done" }));
    });

    it("says why the later steps wait on a device using the browser's recognition", function () {
      storeCapability({ webSpeech: { pass: true, heard: "" } });
      renderDialog();
      assert.isFalse(step("Try it").hasAttribute("disabled"));
      assert.isTrue(step("Read your dingwords").hasAttribute("disabled"));
      assert.include(
        screen.getByRole("dialog").textContent,
        "This needs a faster device",
      );
      assert.notMatch(document.body.textContent ?? "", /whisper/i);
    });
  });

  describe("the switch", function () {
    let save: sinon.SinonStub;
    beforeEach(function () {
      sinon.stub(Meteor, "user").returns({
        _id: "speaker",
        voiceTranscription: false,
        dingwords: ["kakuro"],
        hunts: [],
      });
      save = sinon.stub(setVoiceDingwordSettings, "call");
    });

    it("is described by its help and the device's status", function () {
      render(<VoiceTranscriptionSettings />, { wrapper: LoggedIn });
      const description = (
        screen.getByLabelText(SWITCH).getAttribute("aria-describedby") ?? ""
      )
        .split(" ")
        .map((id) => document.querySelector(`#${CSS.escape(id)}`)?.textContent)
        .join(" ");
      assert.include(description, "never uploaded");
      assert.include(description, "Not set up");
    });

    it("turns straight on where the device is set up", function () {
      storeCapability({ benchmark: passed });
      render(<VoiceTranscriptionSettings />, { wrapper: LoggedIn });
      fireEvent.click(screen.getByLabelText(SWITCH));
      assert.isTrue(save.calledOnce);
      assert.deepEqual(save.firstCall.args[0], { voiceTranscription: true });
      assert.isNull(screen.queryByRole("dialog"));
    });

    it("checks the device first anywhere else, and stays off unless it passes", async function () {
      type Location = { baseUrl: string } | null;
      let answer: (value: Location) => void = () => undefined;
      sinon.stub(deviceChecks, "location").returns(
        new Promise<Location>((resolve) => {
          answer = resolve;
        }),
      );
      render(<VoiceTranscriptionSettings />, { wrapper: LoggedIn });
      fireEvent.click(screen.getByLabelText(SWITCH));
      const dialog = await screen.findByRole("dialog");
      assert.include(
        within(dialog).getByRole("status").textContent,
        "Checking",
      );
      assert.isFalse(save.called);
      act(() => answer(null));
      await waitFor(() =>
        assert.include(
          within(dialog).getByRole("status").textContent,
          "isn't installed on this server",
        ),
      );
      assert.isFalse(save.called);
    });

    it("turns on once the check passes", async function () {
      sinon
        .stub(deviceChecks, "location")
        .resolves({ baseUrl: "http://model.invalid" });
      sinon.stub(deviceChecks, "benchmark").resolves(passed);
      render(<VoiceTranscriptionSettings />, { wrapper: LoggedIn });
      fireEvent.click(screen.getByLabelText(SWITCH));
      await waitFor(() => assert.isTrue(save.calledOnce));
      assert.deepEqual(save.firstCall.args[0], { voiceTranscription: true });
      assert.include(
        within(screen.getByRole("dialog")).getByRole("status").textContent,
        "Ready",
      );
    });

    it("opens the dialog when arriving from the call badge's link", async function () {
      window.history.replaceState(null, "", "#set-up-device");
      render(<VoiceTranscriptionSettings />, { wrapper: LoggedIn });
      const dialog = await screen.findByRole("dialog");
      assert.include(dialog.textContent, "Check it's fast enough");
      assert.isFalse(save.called);
    });

    it("counts the fixes kept on this device", function () {
      const key = "voiceDingwords.calibration";
      const before = localStorage.getItem(key);
      const rewrites = (n: number) =>
        JSON.stringify({
          rewrites: [
            { heard: "semi for", word: "semaphore" },
            { heard: "nano gram", word: "nonogram" },
          ].slice(0, n),
          calibrated: [],
        });
      try {
        localStorage.setItem(key, rewrites(1));
        const one = render(<VoiceTranscriptionSettings />, {
          wrapper: LoggedIn,
        });
        assert.include(one.container.textContent, "1 fix kept");
        cleanup();
        localStorage.setItem(key, rewrites(2));
        const two = render(<VoiceTranscriptionSettings />, {
          wrapper: LoggedIn,
        });
        assert.include(two.container.textContent, "2 fixes kept");
      } finally {
        if (before === null) localStorage.removeItem(key);
        else localStorage.setItem(key, before);
      }
    });

    it("keeps the same shape whatever the check says", function () {
      const { container } = render(<VoiceTranscriptionSettings />, {
        wrapper: LoggedIn,
      });
      const shape = () => ({
        buttons: container.querySelectorAll("button").length,
        rows: [...container.querySelectorAll("div")].filter((d) =>
          ["This device", "Only my voice", "Teammates' words"].includes(
            d.textContent ?? "",
          ),
        ).length,
      });
      const before = shape();
      assert.equal(before.rows, 3);
      act(() => storeCapability({ benchmark: passed }));
      assert.deepEqual(shape(), before);
      assert.include(container.textContent, "Ready");
    });
  });
});

describe("VoiceDingsReceiveSettings", function () {
  afterEach(function () {
    cleanup();
    sinon.restore();
  });

  it("gives removing an alias a 24 px target", function () {
    sinon.stub(Meteor, "user").returns({
      _id: "receiver",
      voiceDingwords: true,
      dingwords: ["kakuro"],
      dingwordAliases: [{ dingword: "kakuro", aliases: ["cockroach"] }],
    });
    render(<VoiceDingsReceiveSettings />, { wrapper: LoggedIn });
    assert.include(document.body.textContent, "kakuro as “cockroach”");
    const remove = screen.getByRole("button", { name: "Remove “cockroach”" });
    const { width, height } = remove.getBoundingClientRect();
    assert.isAtLeast(width, 24);
    assert.isAtLeast(height, 24);
  });
});
