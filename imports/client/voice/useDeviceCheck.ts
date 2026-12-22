import { useEffect, useSyncExternalStore } from "react";
import voiceModelLocation from "../../methods/voiceModelLocation";
import type {
  Benchmark,
  PreScreen,
  StoredCapability,
  WebSpeechCheck,
} from "./capability";
import {
  benchmark,
  checkWebSpeech,
  onCapabilityChange,
  preScreen,
  rawStoredCapability,
  storeCapability,
  storedCapability,
} from "./capability";
import persistStorage from "./persistStorage";
import { installOnDeviceRecognition } from "./WebSpeechListener";

// Why the last check couldn't run at all
export type DeviceCheckError =
  { kind: "noModel" } | { kind: "failed"; message: string };

// Where this device stands, for the profile's status row, the nudge and
// the call badge. "notSetUp" is a device nothing has been learned about
// yet; "unavailable" is one that can't, for now, for the reason given.
export type DeviceStatus =
  | { kind: "notSetUp" }
  | { kind: "checking" }
  | {
      kind: "ready";
      engine: "whisper" | "webspeech";
      benchmark: Benchmark | undefined;
      // The browser the check ran in, when that's no longer this one
      checkedIn: string | undefined;
    }
  | { kind: "failed" }
  | { kind: "unavailable"; why: "noModel" }
  | { kind: "unavailable"; why: "error"; message: string }
  | { kind: "unavailable"; why: "tooSlow"; benchmark: Benchmark }
  | { kind: "unavailable"; why: "probablyTooSlow"; preScreen: PreScreen };

export function deviceStatus(
  stored: StoredCapability | undefined,
  checking: boolean,
  error: DeviceCheckError | undefined,
  userAgent: string,
): DeviceStatus {
  if (checking) return { kind: "checking" };
  // The last check, if it couldn't run, says the most about now
  if (error?.kind === "noModel") return { kind: "unavailable", why: "noModel" };
  if (error)
    return { kind: "unavailable", why: "error", message: error.message };
  const passed = !!stored?.benchmark?.pass || !!stored?.webSpeech?.pass;
  if (passed && stored?.failed) return { kind: "failed" };
  if (passed) {
    return {
      kind: "ready",
      engine: stored?.benchmark?.pass ? "whisper" : "webspeech",
      benchmark: stored?.benchmark,
      checkedIn:
        stored?.userAgent && stored.userAgent !== userAgent
          ? stored.userAgent
          : undefined,
    };
  }
  if (stored?.benchmark) {
    return { kind: "unavailable", why: "tooSlow", benchmark: stored.benchmark };
  }
  if (stored?.preScreen && !stored.preScreen.pass) {
    return {
      kind: "unavailable",
      why: "probablyTooSlow",
      preScreen: stored.preScreen,
    };
  }
  return { kind: "notSetUp" };
}

// One check for the whole page, so a check started in one place (the set-up
// dialog, the nudge) shows in every other
type Snapshot = {
  stored: StoredCapability | undefined;
  checking: boolean;
  error: DeviceCheckError | undefined;
};

let checking = false;
let error: DeviceCheckError | undefined;
let running: Promise<boolean> | undefined;
let snapshot: Snapshot | undefined;
let snapshotRaw: string | null = null;
const listeners = new Set<() => void>();

function changed() {
  listeners.forEach((listener) => listener());
}

onCapabilityChange(changed);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// A new snapshot only when something in it changed, by whatever route
function getSnapshot(): Snapshot {
  const raw = rawStoredCapability();
  if (
    !snapshot ||
    raw !== snapshotRaw ||
    snapshot.checking !== checking ||
    snapshot.error !== error
  ) {
    snapshotRaw = raw;
    snapshot = { stored: storedCapability(), checking, error };
  }
  return snapshot;
}

// What a check runs, in an object so tests can stand in for the slow parts
export const deviceChecks = {
  location: () => voiceModelLocation.callPromise(),
  benchmark,
  checkWebSpeech,
};

// Runs the benchmark, and the browser's own recognition where whisper
// doesn't pass; resolves to whether either passed. Call it from the click:
// installing the browser's language pack needs one. A check already running
// is joined rather than started again.
export function runDeviceCheck(): Promise<boolean> {
  if (running) return running;
  // Installing the browser's language pack needs the click, so it starts
  // before anything is awaited, as does asking to keep the models
  const installing = installOnDeviceRecognition();
  void persistStorage();
  checking = true;
  error = undefined;
  changed();
  running = (async () => {
    try {
      const location = await deviceChecks.location();
      if (!location) {
        error = { kind: "noModel" };
        return false;
      }
      let whisperError: Error | undefined;
      let result: Benchmark | undefined;
      try {
        result = await deviceChecks.benchmark(location.baseUrl);
      } catch (e) {
        whisperError = e instanceof Error ? e : new Error(String(e));
      }
      // The browser's recognition only matters where whisper can't
      let webSpeech: WebSpeechCheck | undefined;
      if (!result?.pass && (await installing)) {
        webSpeech = await deviceChecks
          .checkWebSpeech(location.baseUrl)
          .catch(() => undefined);
      }
      storeCapability({
        benchmark: result,
        webSpeech,
        failed: false,
        busyCalls: 0,
      });
      if (whisperError && !webSpeech?.pass) throw whisperError;
      return result?.pass === true || webSpeech?.pass === true;
    } catch (e) {
      error = {
        kind: "failed",
        message: e instanceof Error ? e.message : String(e),
      };
      return false;
    } finally {
      checking = false;
      running = undefined;
      changed();
    }
  })();
  return running;
}

// Where this device stands now, for after a check
export function currentDeviceStatus(): DeviceStatus {
  const now = getSnapshot();
  return deviceStatus(now.stored, now.checking, now.error, navigator.userAgent);
}

// Forgets a check that couldn't run, for tests to start clean
export function resetDeviceCheck() {
  error = undefined;
  changed();
}

// The pre-screen runs once per device, in idle time; this is it, once per
// page however many ask
let preScreening = false;
function preScreenOnce() {
  if (preScreening || storedCapability()?.preScreen) return;
  preScreening = true;
  void preScreen()
    .then((result) => storeCapability({ preScreen: result }))
    .finally(() => {
      preScreening = false;
    });
}

export type DeviceCheck = {
  // Undefined until the silent pre-screen has run on this device
  preScreen: PreScreen | undefined;
  benchmark: Benchmark | undefined;
  webSpeech: WebSpeechCheck | undefined;
  failed: boolean;
  canTranscribe: boolean;
  checking: boolean;
  status: DeviceStatus;
  runBenchmark: () => Promise<boolean>;
};

// This device's fitness for transcribing, for the profile settings, the
// nudge and the call badge. Runs the pre-screen, in idle time, if it hasn't
// been and prescreen is set; the benchmark only when asked.
export default function useDeviceCheck({
  prescreen = true,
}: {
  prescreen?: boolean;
} = {}): DeviceCheck {
  const current = useSyncExternalStore(subscribe, getSnapshot);
  const hasPreScreen = !!current.stored?.preScreen;

  useEffect(() => {
    if (!prescreen || hasPreScreen) return undefined;
    // Safari has no requestIdleCallback
    if ("requestIdleCallback" in globalThis) {
      const idle = requestIdleCallback(preScreenOnce, { timeout: 10_000 });
      return () => cancelIdleCallback(idle);
    }
    const timer = setTimeout(preScreenOnce, 2000);
    return () => clearTimeout(timer);
  }, [prescreen, hasPreScreen]);

  return {
    preScreen: current.stored?.preScreen,
    benchmark: current.stored?.benchmark,
    webSpeech: current.stored?.webSpeech,
    failed: !!current.stored?.failed,
    canTranscribe:
      (!!current.stored?.benchmark?.pass ||
        !!current.stored?.webSpeech?.pass) &&
      !current.stored?.failed,
    checking: current.checking,
    status: deviceStatus(
      current.stored,
      current.checking,
      current.error,
      navigator.userAgent,
    ),
    runBenchmark: runDeviceCheck,
  };
}
