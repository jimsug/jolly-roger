import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Flags from "../../Flags";
import { foldDingwordText } from "../../lib/fork/dingwordMatch";
import Hunts from "../../lib/models/Hunts";
import voiceDingwordVocabulary, {
  vocabularyId,
} from "../../lib/publications/voiceDingwordVocabulary";
import reportCallSpeech from "../../methods/reportCallSpeech";
import voiceModelLocation from "../../methods/voiceModelLocation";
import type { MicTap } from "../audio/micTap";
import { useMeteorUser } from "../hooks/useMeteorUser";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import VoiceDingwordVocabulary from "../voiceDingwordVocabulary";
import { applyRewrites, storedCalibration } from "./calibration";
import {
  storeCapability,
  storedCapability,
  transcriberDevice,
  voiceEngine,
} from "./capability";
import startMicCapture from "./micCapture";
import { persistStorageIfUndecided } from "./persistStorage";
import Transcriber from "./Transcriber";
import UtteranceChunker from "./UtteranceChunker";
import useDeviceCheck from "./useDeviceCheck";
import type { PressureState, SchedulerState } from "./VoiceScheduler";
import VoiceScheduler from "./VoiceScheduler";
import { gateVoiceprint } from "./voiceprint";
import WebSpeechSession from "./webSpeechSession";

// What the speaker's badge shows. "unavailable" covers what keeps it from
// starting that isn't this device (not opted in, the hunt or a kill switch
// says no). Opted in where it's allowed, but on a device that hasn't passed
// a check, it's "not-set-up", or "failed" once a call marked it so, so the
// badge can say why it isn't listening rather than vanish.
export type VoiceTranscriptionStatus =
  | "unavailable"
  | "not-set-up"
  | "idle"
  | "loading"
  | "listening"
  | "paused-busy"
  | "paused-by-you"
  | "off-busy"
  | "failed";

export type VoiceTranscriptionControls = {
  status: VoiceTranscriptionStatus;
  // Teammates' dingwords this speaker hasn't read yet, once they've done a
  // reading: worth topping up after the call
  newWords: number;
  pauseForCall: () => void;
  resume: () => void;
};

// Transcribes the user's own speech in a puzzle call, when everything allows
// it, and reports the bits around possible dingwords (docs/voice-dingwords.md).
// Mounted while in a call; the tap is undefined otherwise.
export default function useVoiceTranscription({
  huntId,
  puzzleId,
  tap,
  peerId,
  muted,
}: {
  huntId: string;
  puzzleId: string;
  tap: MicTap | undefined;
  peerId: string | undefined;
  muted: boolean;
}): VoiceTranscriptionControls {
  const [pausedByUser, setPausedByUser] = useState(false);
  const transcriptionOn = !!useMeteorUser().voiceTranscription;
  const allowed = useTracker(
    () =>
      !Flags.active("disable.voice_dingwords") &&
      !Flags.active("disable.dingwords") &&
      !!Hunts.findOne(huntId)?.allowVoiceDingwords &&
      transcriptionOn,
    [huntId, transcriptionOn],
  );
  // Read through the hook so a check passing, or a crash marking the device
  // failed, is seen straight away
  const deviceCheck = useDeviceCheck({ prescreen: false });
  const saveData = !!(
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection?.saveData;
  // The tap is a new object on every render; what it holds isn't
  const audioContext = tap?.audioContext;
  const localStream = tap?.localStream;

  // At the start of each call, ask to keep the models and the voiceprint,
  // if the browser hasn't decided yet
  const inCall = !!localStream;
  useEffect(() => {
    if (allowed && inCall) void persistStorageIfUndecided();
  }, [allowed, inCall]);
  const ready =
    allowed &&
    !!tap &&
    !!peerId &&
    !pausedByUser &&
    !saveData &&
    deviceCheck.canTranscribe;

  // Only the words of people outside this call: those in it hear it anyway
  useTypedSubscribe(ready ? voiceDingwordVocabulary : undefined, {
    huntId,
    puzzleId,
  });
  const { words, aliases } = useTracker(() => {
    const doc = VoiceDingwordVocabulary.findOne(vocabularyId(huntId, puzzleId));
    return { words: doc?.words ?? [], aliases: doc?.aliases ?? [] };
  }, [huntId, puzzleId]);
  // With nobody to listen for, nothing loads (or what's loaded goes, freeing
  // the transcriber's memory) until somebody is
  const hasWords = words.length > 0;
  const enabled = ready && hasWords;
  // Read when transcribing, so a change doesn't restart anything. The
  // dingwords prompt the transcriber; their aliases are only matched.
  const vocabulary = useRef({ words, aliases });
  vocabulary.current = { words, aliases };
  // The browser's recognition takes the words when it starts, so it's told
  const webSpeech = useRef<WebSpeechSession | undefined>(undefined);
  useEffect(() => {
    webSpeech.current?.refreshVocabulary();
  }, [words]);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const [running, setRunning] = useState<
    "loading" | SchedulerState | "failed" | undefined
  >();

  useEffect(() => {
    if (!enabled || !audioContext || !localStream || !peerId) {
      setRunning(undefined);
      return undefined;
    }
    const stableTap = { audioContext, localStream };
    let stopped = false;
    const cleanups: (() => void)[] = [];
    let scheduler: VoiceScheduler | undefined;
    setRunning("loading");

    void (async () => {
      try {
        const report = (windows: string[]) =>
          reportCallSpeech.callPromise({ huntId, puzzleId, windows });
        const allWords = () => [
          ...vocabulary.current.words,
          ...vocabulary.current.aliases,
        ];
        const battery = await watchBattery();
        const mobile = !!(
          navigator as Navigator & { userAgentData?: { mobile?: boolean } }
        ).userAgentData?.mobile;

        if (voiceEngine(!!gateVoiceprint()) === "webspeech") {
          const track = localStream.getAudioTracks()[0];
          if (!track || stopped) return;
          const session = new WebSpeechSession(track, {
            vocabulary: allWords,
            phrases: () => vocabulary.current.words,
            rewrite,
            report,
            onState: (state) => {
              if (state === "failed") storeCapability({ failed: true });
              setRunning(state);
            },
          });
          webSpeech.current = session;
          cleanups.push(() => {
            session.stop();
            webSpeech.current = undefined;
          });
          // Muting silences the track, so that needs nothing here
          const check = () =>
            session.setPaused(
              battery.low() ||
                (mobile && document.visibilityState === "hidden"),
            );
          battery.onChange(check);
          document.addEventListener("visibilitychange", check);
          cleanups.push(() =>
            document.removeEventListener("visibilitychange", check),
          );
          session.start();
          check();
          return;
        }

        const location = await voiceModelLocation.callPromise();
        if (!location || stopped) {
          setRunning(location ? undefined : "failed");
          return;
        }
        const onCrash = () => {
          // A crash (often running out of memory) means this device can't
          // do it: off until the benchmark is run again
          storeCapability({ failed: true });
          scheduler?.stop();
          setRunning("failed");
        };
        let transcriber = new Transcriber();
        cleanups.push(() => transcriber.terminate());
        transcriber.onCrash = onCrash;
        const device = transcriberDevice();
        // The gate's model loads now, not on the first utterance: a slow
        // first batch lets utterances pile up, and the scheduler takes that
        // for a busy device
        const speaker = !!gateVoiceprint();
        try {
          await transcriber.load(location.baseUrl, device, { speaker });
        } catch (e) {
          // A GPU that worked in the benchmark but won't now: the CPU, which
          // the device check also passed on or it wouldn't be here
          if (device !== "webgpu") throw e;
          transcriber.terminate();
          transcriber = new Transcriber();
          transcriber.onCrash = onCrash;
          await transcriber.load(location.baseUrl, "wasm", { speaker });
        }
        if (stopped) return;

        scheduler = new VoiceScheduler({
          transcribe: (utterances) =>
            transcriber.transcribe(
              utterances,
              vocabulary.current.words,
              gateVoiceprint(),
            ),
          report,
          vocabulary: allWords,
          rewrite,
          benchmarkMs: storedCapability()?.benchmark?.ms ?? 1000,
          onState: (state) => {
            setRunning(state);
            if (state === "off") {
              // Gave up on this call for being busy; twice running and the
              // device is marked failed
              const busyCalls = (storedCapability()?.busyCalls ?? 0) + 1;
              storeCapability({ busyCalls, failed: busyCalls >= 2 });
              transcriber.terminate();
            }
          },
        });
        const activeScheduler = scheduler;
        cleanups.push(() => activeScheduler.stop());

        // Puzzle work comes first: back off whenever the system is under
        // pressure, where the browser can say
        const Observer = (
          window as Window & {
            PressureObserver?: new (
              callback: (records: { state: PressureState }[]) => void,
            ) => { observe(source: "cpu"): Promise<void>; disconnect(): void };
          }
        ).PressureObserver;
        if (Observer) {
          const observer = new Observer((records) => {
            const latest = records.at(-1);
            if (latest) activeScheduler.setPressure(latest.state);
          });
          await observer.observe("cpu").catch(() => undefined);
          cleanups.push(() => observer.disconnect());
        }

        // Low battery, or a phone's tab in the background: drop speech
        // rather than transcribe it (checked as audio comes in)

        const chunker = new UtteranceChunker(
          audioContext.sampleRate,
          (audio, endedAt) => activeScheduler.add(audio, endedAt),
        );
        const stopCapture = await startMicCapture(stableTap, (samples) => {
          const skip =
            mutedRef.current ||
            battery.low() ||
            (mobile && document.visibilityState === "hidden");
          if (skip) {
            chunker.finish();
          } else {
            chunker.push(samples);
          }
        });
        cleanups.push(stopCapture);
        if (stopped) return;

        // A call that ends without giving up resets the run of busy calls
        cleanups.push(() => {
          if (activeScheduler.current !== "off") {
            storeCapability({ busyCalls: 0 });
          }
        });
        setRunning(activeScheduler.current);
      } catch {
        if (!stopped) setRunning("failed");
      }
    })();

    return () => {
      stopped = true;
      cleanups.toReversed().forEach((cleanup) => cleanup());
    };
  }, [enabled, audioContext, localStream, peerId, huntId, puzzleId]);

  const pauseForCall = useCallback(() => setPausedByUser(true), []);
  const resume = useCallback(() => setPausedByUser(false), []);

  let status: VoiceTranscriptionStatus;
  if (allowed && !deviceCheck.canTranscribe) {
    status = deviceCheck.failed ? "failed" : "not-set-up";
  } else if (pausedByUser && allowed) status = "paused-by-you";
  else if (ready && !hasWords) status = "idle";
  else if (!running) status = "unavailable";
  else if (running === "paused") status = "paused-busy";
  else if (running === "off") status = "off-busy";
  else status = running;
  const newWords = useMemo(
    () =>
      status === "listening"
        ? countNewWords(words, storedCalibration().calibrated, voiceEngine)
        : 0,
    [status, words],
  );
  return { status, newWords, pauseForCall, resume };
}

// The speaker's rewrites, as they are now
function rewrite(text: string) {
  return applyRewrites(text, storedCalibration().rewrites);
}

// Whether the battery is low (discharging, under 20%), where the browser
// says
async function watchBattery(): Promise<{
  low: () => boolean;
  onChange: (fn: () => void) => void;
}> {
  const battery = await (
    navigator as Navigator & {
      getBattery?: () => Promise<{
        charging: boolean;
        level: number;
        addEventListener(type: string, fn: () => void): void;
      }>;
    }
  )
    .getBattery?.()
    .catch(() => undefined);
  return {
    low: () => !!battery && !battery.charging && battery.level < 0.2,
    onChange: (fn) => {
      battery?.addEventListener("levelchange", fn);
      battery?.addEventListener("chargingchange", fn);
    },
  };
}

// How many of the words haven't been read in a reading, counted only for
// someone who has done one (else it's the profile's job to suggest it) and
// is on whisper, which readings calibrate
export function countNewWords(
  words: string[],
  calibrated: string[],
  engine: (gated: boolean) => string | undefined,
): number {
  if (calibrated.length === 0 || engine(!!gateVoiceprint()) !== "whisper") {
    return 0;
  }
  const done = new Set(calibrated);
  return new Set(words.map(foldDingwordText).filter((w) => !done.has(w))).size;
}
