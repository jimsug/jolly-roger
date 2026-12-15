import { Meteor } from "meteor/meteor";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import sinon from "sinon";
import VoiceDingwordsNudge from "../../../../imports/client/components/VoiceDingwordsNudge";
import { storeCapability } from "../../../../imports/client/voice/capability";
import type { HuntType } from "../../../../imports/lib/models/Hunts";
import Hunts from "../../../../imports/lib/models/Hunts";

const HUNT_ID = "voiceNudgeHunt";
const keys = [
  "voiceDingwords.capability",
  "voiceDingwords.dismissed.setUp",
  "voiceDingwords.snoozedUntil.setUp",
  "voiceDingwords.dismissed.receive",
  "voiceDingwords.snoozedUntil.receive",
];
const passed = { pass: true, ms: 1500, rtf: 0.14, heard: "" };

describe("VoiceDingwordsNudge", function () {
  let saved: (string | null)[];
  beforeEach(function () {
    saved = keys.map((key) => localStorage.getItem(key));
    keys.forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem("voiceDingwords.closed.setUp");
    sessionStorage.removeItem("voiceDingwords.closed.receive");
    sinon.stub(Hunts, "findOne").returns({
      _id: HUNT_ID,
      allowVoiceDingwords: true,
    } as HuntType);
  });
  afterEach(function () {
    cleanup();
    sinon.restore();
    keys.forEach((key, i) => {
      const value = saved[i];
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
  });

  describe("setting up a device", function () {
    beforeEach(function () {
      sinon.stub(Meteor, "user").returns({
        _id: "speaker",
        voiceTranscription: true,
        voiceDingwords: false,
      });
    });

    it("asks someone who is on for the account, on a device that isn't set up", function () {
      storeCapability({ preScreen: { pass: true, reason: "has 8 cores" } });
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />);
      assert.exists(
        screen.getByText(
          "You're set to listen for teammates' dingwords, but this device isn't set up.",
        ),
      );
      assert.exists(screen.getByRole("button", { name: "Set it up" }));
    });

    it("asks again to check a device that stopped working in a call", function () {
      storeCapability({ benchmark: passed, failed: true });
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />);
      assert.exists(screen.getByText(/it stopped working on this device/));
      assert.exists(screen.getByRole("button", { name: "Check it again" }));
    });

    it("leaves a device that's ready, or one the pre-screen ruled out, alone", function () {
      storeCapability({ benchmark: passed });
      const { container } = render(<VoiceDingwordsNudge huntId={HUNT_ID} />);
      assert.equal(container.textContent, "");
      cleanup();
      localStorage.removeItem("voiceDingwords.capability");
      storeCapability({
        preScreen: { pass: false, reason: "reports 4 GB", memoryGb: 4 },
      });
      const again = render(<VoiceDingwordsNudge huntId={HUNT_ID} />);
      assert.equal(again.container.textContent, "");
    });

    it("stops asking on this device once told", function () {
      storeCapability({ preScreen: { pass: true, reason: "has 8 cores" } });
      const { container } = render(<VoiceDingwordsNudge huntId={HUNT_ID} />);
      fireEvent.click(
        screen.getByRole("button", { name: "Not on this device" }),
      );
      assert.equal(container.textContent, "");
      cleanup();
      const again = render(<VoiceDingwordsNudge huntId={HUNT_ID} />);
      assert.equal(again.container.textContent, "");
      assert.equal(localStorage.getItem("voiceDingwords.dismissed.setUp"), "1");
    });
  });
});
