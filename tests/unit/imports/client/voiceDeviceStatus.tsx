import { cleanup, render, screen } from "@testing-library/react";
import { assert } from "chai";
import i18next from "i18next";
import VoiceDeviceStatus, {
  deviceStatusText,
} from "../../../../imports/client/components/VoiceDeviceStatus";
import type { StoredCapability } from "../../../../imports/client/voice/capability";
import type { DeviceStatus } from "../../../../imports/client/voice/useDeviceCheck";
import { deviceStatus } from "../../../../imports/client/voice/useDeviceCheck";
import { VOICE_MODEL_PREFIX } from "../../../../imports/lib/voiceModel";

const chrome = (version: number) =>
  `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version}.0.0.0 Safari/537.36`;
const whisper = (pass: boolean, ms = 1500) => ({
  pass,
  ms,
  rtf: ms / 11000,
  heard: "",
  device: "wasm" as const,
});
const stored = (rest: Partial<StoredCapability>): StoredCapability => ({
  model: VOICE_MODEL_PREFIX,
  userAgent: chrome(143),
  ...rest,
});

describe("voice device status", function () {
  describe("deviceStatus", function () {
    const status = (
      capability: StoredCapability | undefined,
      checking = false,
      error?: Parameters<typeof deviceStatus>[2],
    ) => deviceStatus(capability, checking, error, chrome(143));

    it("is not set up until something is known", function () {
      assert.deepEqual(status(undefined), { kind: "notSetUp" });
      assert.deepEqual(
        status(stored({ preScreen: { pass: true, reason: "has 8 cores" } })),
        { kind: "notSetUp" },
      );
    });

    it("is checking while a check runs, whatever was there", function () {
      assert.deepEqual(status(stored({ benchmark: whisper(true) }), true), {
        kind: "checking",
      });
    });

    it("is ready once a check passed, saying where it ran if not here", function () {
      const ready = status(stored({ benchmark: whisper(true) }));
      assert.equal(ready.kind, "ready");
      assert.isUndefined((ready as { checkedIn?: string }).checkedIn);
      const older = status(
        stored({ benchmark: whisper(true), userAgent: chrome(141) }),
      );
      assert.equal((older as { checkedIn?: string }).checkedIn, chrome(141));
      assert.deepInclude(
        status(stored({ webSpeech: { pass: true, heard: "" } })),
        { kind: "ready", engine: "webspeech" },
      );
    });

    it("is failed once a call marked it so", function () {
      assert.deepEqual(
        status(stored({ benchmark: whisper(true), failed: true })),
        { kind: "failed" },
      );
    });

    it("is unavailable, and says why, where it can't", function () {
      assert.deepInclude(status(stored({ benchmark: whisper(false, 5000) })), {
        kind: "unavailable",
        why: "tooSlow",
      });
      assert.deepInclude(
        status(
          stored({
            preScreen: { pass: false, reason: "reports 4 GB", memoryGb: 4 },
          }),
        ),
        { kind: "unavailable", why: "probablyTooSlow" },
      );
      assert.deepEqual(status(undefined, false, { kind: "noModel" }), {
        kind: "unavailable",
        why: "noModel",
      });
      assert.deepEqual(
        status(stored({ benchmark: whisper(true) }), false, {
          kind: "failed",
          message: "Worker failed to load",
        }),
        { kind: "unavailable", why: "error", message: "Worker failed to load" },
      );
    });
  });

  describe("deviceStatusText", function () {
    const t = i18next.t.bind(i18next);

    it("says not set up more firmly when the switch is on", function () {
      const on = deviceStatusText({ kind: "notSetUp" }, true, t);
      assert.equal(on.badge?.bg, "warning");
      assert.include(on.line, "not listening on this device yet");
      const off = deviceStatusText({ kind: "notSetUp" }, false, t);
      assert.include(off.line, "checks this device first");
    });

    it("gives the timing, and the older browser a check ran in", function () {
      const ready: DeviceStatus = {
        kind: "ready",
        engine: "whisper",
        benchmark: whisper(true, 1500),
        checkedIn: chrome(141),
      };
      const text = deviceStatusText(ready, true, t, chrome(143));
      assert.equal(text.badge?.label, "Ready");
      assert.equal(
        text.line,
        "1.5 s for 11 s of speech. Checked on Chrome 141.",
      );
    });

    it("says a check that couldn't run, in a sentence", function () {
      const text = deviceStatusText(
        { kind: "unavailable", why: "error", message: "Failed to fetch" },
        true,
        t,
      );
      assert.equal(text.badge?.label, "Couldn't check");
      assert.equal(
        text.line,
        "The check couldn't run: Failed to fetch. Check again, or try later.",
      );
    });

    it("never says whisper", function () {
      const statuses: DeviceStatus[] = [
        { kind: "notSetUp" },
        { kind: "checking" },
        {
          kind: "ready",
          engine: "webspeech",
          benchmark: undefined,
          checkedIn: undefined,
        },
        { kind: "failed" },
        { kind: "unavailable", why: "noModel" },
        { kind: "unavailable", why: "tooSlow", benchmark: whisper(false) },
        {
          kind: "unavailable",
          why: "probablyTooSlow",
          preScreen: { pass: false, reason: "", cores: 4 },
        },
      ];
      for (const status of statuses) {
        for (const on of [true, false]) {
          const { badge, line } = deviceStatusText(status, on, t);
          assert.notMatch(`${badge?.label} ${line}`, /whisper/i, status.kind);
        }
      }
    });
  });

  describe("VoiceDeviceStatus", function () {
    afterEach(function () {
      cleanup();
    });

    it("puts the status in a live region", function () {
      render(<VoiceDeviceStatus status={{ kind: "checking" }} on />);
      assert.include(screen.getByRole("status").textContent, "Checking…");
    });
  });
});
