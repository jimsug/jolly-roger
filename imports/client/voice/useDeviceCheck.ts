import { useCallback, useEffect, useState } from "react";
import voiceModelLocation from "../../methods/voiceModelLocation";
import type { Benchmark, PreScreen } from "./capability";
import {
  benchmark,
  deviceCanTranscribe,
  preScreen,
  storeCapability,
  storedCapability,
} from "./capability";

export type DeviceCheck = {
  // Undefined until the silent pre-screen has run on this device
  preScreen: PreScreen | undefined;
  benchmark: Benchmark | undefined;
  failed: boolean;
  canTranscribe: boolean;
  checking: boolean;
  // Why the last benchmark couldn't run at all
  error: string | undefined;
  runBenchmark: () => Promise<boolean>;
};

// This device's fitness for transcribing, for the profile settings and the
// nudge. Runs the pre-screen once per device, in idle time, if it hasn't
// been and prescreen is set; the benchmark only when asked.
export default function useDeviceCheck({
  prescreen = true,
}: {
  prescreen?: boolean;
} = {}): DeviceCheck {
  const [stored, setStored] = useState(storedCapability);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!prescreen || stored?.preScreen) return undefined;
    let cancelled = false;
    const run = () => {
      void preScreen().then((result) => {
        storeCapability({ preScreen: result });
        if (!cancelled) setStored(storedCapability());
      });
    };
    // Safari has no requestIdleCallback
    if ("requestIdleCallback" in globalThis) {
      const idle = requestIdleCallback(run, { timeout: 10_000 });
      return () => {
        cancelled = true;
        cancelIdleCallback(idle);
      };
    }
    const timer = setTimeout(run, 2000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [prescreen, stored?.preScreen]);

  const runBenchmark = useCallback(async () => {
    setChecking(true);
    setError(undefined);
    try {
      const location = await voiceModelLocation.callPromise();
      if (!location) {
        setError("The speech model isn't installed on this server yet.");
        return false;
      }
      const result = await benchmark(location.baseUrl);
      storeCapability({ benchmark: result, failed: false, busyCalls: 0 });
      return result.pass;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setStored(storedCapability());
      setChecking(false);
    }
  }, []);

  return {
    preScreen: stored?.preScreen,
    benchmark: stored?.benchmark,
    failed: !!stored?.failed,
    canTranscribe: deviceCanTranscribe(),
    checking,
    error,
    runBenchmark,
  };
}
