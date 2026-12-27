import { Meteor } from "meteor/meteor";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import sinon from "sinon";
import VoiceDingwordsNudge from "../../../../imports/client/components/VoiceDingwordsNudge";
import { storeCapability } from "../../../../imports/client/voice/capability";
import {
  deviceChecks,
  resetDeviceCheck,
} from "../../../../imports/client/voice/useDeviceCheck";
import type { HuntType } from "../../../../imports/lib/models/Hunts";
import Hunts from "../../../../imports/lib/models/Hunts";
import setVoiceDingwordSettings from "../../../../imports/methods/setVoiceDingwordSettings";
import voiceDingwordReceivers from "../../../../imports/methods/voiceDingwordReceivers";
import { LoggedIn } from "../../fork/client/loggedIn";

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
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      assert.exists(
        screen.getByText(
          "You're set to listen for teammates' dingwords, but this device isn't set up.",
        ),
      );
      assert.exists(screen.getByRole("button", { name: "Set it up" }));
    });

    it("asks again to check a device that stopped working in a call", function () {
      storeCapability({ benchmark: passed, failed: true });
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      assert.exists(screen.getByText(/it stopped working on this device/));
      assert.exists(screen.getByRole("button", { name: "Check it again" }));
    });

    it("leaves a device that's ready, or one the pre-screen ruled out, alone", function () {
      storeCapability({ benchmark: passed });
      const { container } = render(<VoiceDingwordsNudge huntId={HUNT_ID} />, {
        wrapper: LoggedIn,
      });
      assert.equal(container.textContent, "");
      cleanup();
      localStorage.removeItem("voiceDingwords.capability");
      storeCapability({
        preScreen: { pass: false, reason: "reports 4 GB", memoryGb: 4 },
      });
      const again = render(<VoiceDingwordsNudge huntId={HUNT_ID} />, {
        wrapper: LoggedIn,
      });
      assert.equal(again.container.textContent, "");
    });

    it("stops asking on this device once told", function () {
      storeCapability({ preScreen: { pass: true, reason: "has 8 cores" } });
      const { container } = render(<VoiceDingwordsNudge huntId={HUNT_ID} />, {
        wrapper: LoggedIn,
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Not on this device" }),
      );
      assert.equal(container.textContent, "");
      cleanup();
      const again = render(<VoiceDingwordsNudge huntId={HUNT_ID} />, {
        wrapper: LoggedIn,
      });
      assert.equal(again.container.textContent, "");
      assert.equal(localStorage.getItem("voiceDingwords.dismissed.setUp"), "1");
    });
  });
});

describe("VoiceDingwordsNudge's offers", function () {
  const KEYS = [
    "voiceDingwords.capability",
    "voiceDingwords.snoozedUntil.transcribe",
    "voiceDingwords.snoozedUntil.receive",
    "voiceDingwords.dismissed.receive",
  ];
  let saved: (string | null)[];
  let save: sinon.SinonStub;
  beforeEach(function () {
    saved = KEYS.map((key) => localStorage.getItem(key));
    KEYS.forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem("voiceDingwords.closed.transcribe");
    sessionStorage.removeItem("voiceDingwords.closed.receive");
    resetDeviceCheck();
    sinon.stub(Hunts, "findOne").returns({
      _id: HUNT_ID,
      allowVoiceDingwords: true,
    } as HuntType);
    sinon.stub(voiceDingwordReceivers, "callPromise").resolves(true);
    save = sinon.stub(setVoiceDingwordSettings, "call").callsArg(1);
  });
  afterEach(function () {
    cleanup();
    sinon.restore();
    resetDeviceCheck();
    KEYS.forEach((key, i) => {
      const value = saved[i];
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
  });

  describe("transcribing", function () {
    beforeEach(function () {
      sinon.stub(Meteor, "user").returns({ _id: "speaker", dingwords: [] });
      storeCapability({ preScreen: { pass: true, reason: "has 8 cores" } });
    });

    it("says what it downloads before you turn it on", async function () {
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      await screen.findByRole("button", { name: "Turn on" });
      assert.match(
        document.body.textContent ?? "",
        /checks this device first, which downloads about \d+ MB/,
      );
    });

    it("says the check couldn't run, rather than that the device is too slow", async function () {
      sinon.stub(deviceChecks, "location").resolves(null);
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      fireEvent.click(await screen.findByRole("button", { name: "Turn on" }));
      await screen.findByText(
        "The speech model isn't installed on this server yet, so it stays off here.",
      );
      assert.notInclude(document.body.textContent, "fast enough");
      assert.isFalse(save.called);
    });

    it("says a check that failed to load failed", async function () {
      sinon
        .stub(deviceChecks, "location")
        .resolves({ baseUrl: "http://model.invalid" });
      sinon
        .stub(deviceChecks, "benchmark")
        .rejects(new Error("Worker failed to load"));
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      fireEvent.click(await screen.findByRole("button", { name: "Turn on" }));
      await screen.findByText(
        "The check couldn't run, so it stays off here: Worker failed to load",
      );
    });

    it("says a slow device is too slow", async function () {
      sinon
        .stub(deviceChecks, "location")
        .resolves({ baseUrl: "http://model.invalid" });
      sinon
        .stub(deviceChecks, "benchmark")
        .resolves({ pass: false, ms: 5000, rtf: 0.45, heard: "" });
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      fireEvent.click(await screen.findByRole("button", { name: "Turn on" }));
      await screen.findByText(/isn't fast enough for it/);
    });
  });

  describe("receiving", function () {
    beforeEach(function () {
      sinon.stub(Meteor, "user").returns({
        _id: "receiver",
        dingwords: ["kakuro"],
        voiceTranscription: false,
      });
    });

    it("can be told not to ask again, which is a no", function () {
      const { container } = render(<VoiceDingwordsNudge huntId={HUNT_ID} />, {
        wrapper: LoggedIn,
      });
      fireEvent.click(screen.getByRole("button", { name: "Don't ask again" }));
      assert.isTrue(save.calledOnce);
      assert.deepEqual(save.firstCall.args[0], { voiceDingwords: false });
      assert.equal(container.textContent, "");
    });

    it("says when saving an answer failed", async function () {
      save.callsArgWith(1, new Meteor.Error(500, "Server's gone"));
      render(<VoiceDingwordsNudge huntId={HUNT_ID} />, { wrapper: LoggedIn });
      fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
      await screen.findByText("Couldn't save that: Server's gone");
    });
  });
});
