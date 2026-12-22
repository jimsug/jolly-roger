import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { DEFAULT_VOICE_SAMPLE_PASSAGE } from "../../lib/voiceSamplePassage";
import voiceModelLocation from "../../methods/voiceModelLocation";
import voiceSamplePassage from "../../methods/voiceSamplePassage";
import { transcriberDevice } from "../voice/capability";
import persistStorage from "../voice/persistStorage";
import type { ReadingRecorder } from "../voice/recordReading";
import recordReading from "../voice/recordReading";
import Transcriber from "../voice/Transcriber";
import { saveVoiceprint } from "../voice/voiceprint";

const Passage = styled.p`
  font-size: 1.25rem;
  line-height: 1.5;
  margin: 1rem 0;
`;

type Step = "intro" | "reading" | "working" | "done" | "error";

// Records about 20 s of the user reading a neutral passage and turns it
// into a voiceprint for the own-voice gate, on this device, as a step of
// setting it up
const VoiceSamplePanel = ({
  onSaved,
  startLabel,
}: {
  onSaved: () => void;
  startLabel: string;
}) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>("intro");
  // This server's own passage, if it set one
  const [passage, setPassage] = useState<string>();
  const [error, setError] = useState<string>();
  const recorder = useRef<ReadingRecorder | undefined>(undefined);
  const transcriber = useRef<Transcriber | undefined>(undefined);
  const loaded = useRef<Promise<unknown> | undefined>(undefined);
  // Bumped by every clean-up, so a start still getting going can tell it
  // was cancelled, or its step left, while it waited
  const generation = useRef(0);

  const cleanUp = useCallback(() => {
    generation.current += 1;
    recorder.current?.cancel();
    recorder.current = undefined;
    transcriber.current?.terminate();
    transcriber.current = undefined;
  }, []);
  useEffect(() => cleanUp, [cleanUp]);

  const fail = useCallback(
    (e: unknown) => {
      cleanUp();
      setError(e instanceof Error ? e.message : String(e));
      setStep("error");
    },
    [cleanUp],
  );

  const reset = useCallback(() => {
    cleanUp();
    setStep("intro");
    setError(undefined);
  }, [cleanUp]);

  const start = useCallback(() => {
    const run = generation.current;
    // On the click, so the voiceprint and the models are kept
    void persistStorage();
    void (async () => {
      try {
        const [location, serverPassage] = await Promise.all([
          voiceModelLocation.callPromise(),
          voiceSamplePassage.callPromise(),
        ]);
        setPassage(serverPassage ?? undefined);
        if (!location) {
          throw new Error(
            t(
              "profile.voice.sample.noModel",
              "The speech model isn't installed on this server yet.",
            ),
          );
        }
        if (run !== generation.current) return;
        transcriber.current = new Transcriber();
        // With the speaker model, which loads while they read
        const loading = transcriber.current.load(
          location.baseUrl,
          transcriberDevice(),
          { speaker: true },
        );
        // Stopping it before it has loaded (Cancel, or leaving the step)
        // rejects this, which only matters to whatever awaits it later
        loading.catch(() => undefined);
        loaded.current = loading;
        const recording = await recordReading();
        if (run !== generation.current) {
          recording.cancel();
          return;
        }
        recorder.current = recording;
        setStep("reading");
      } catch (e) {
        if (run === generation.current) fail(e);
      }
    })();
  }, [fail, t]);

  const finish = useCallback(() => {
    const recordings = recorder.current?.finish() ?? [];
    recorder.current = undefined;
    setStep("working");
    void (async () => {
      try {
        await loaded.current;
        saveVoiceprint(await transcriber.current!.enrol(recordings));
        cleanUp();
        setStep("done");
        onSaved();
      } catch (e) {
        fail(e);
      }
    })();
  }, [cleanUp, fail, onSaved]);

  let body;
  let footer;
  switch (step) {
    case "intro":
      body = null;
      footer = (
        <Button variant="outline-primary" size="sm" onClick={start}>
          {startLabel}
        </Button>
      );
      break;
    case "reading":
      body = (
        <Passage>
          {passage ??
            t("profile.voice.sample.passage", DEFAULT_VOICE_SAMPLE_PASSAGE)}
        </Passage>
      );
      footer = (
        <>
          <Button variant="outline-primary" size="sm" onClick={finish}>
            {t("profile.voice.sample.finish", "Finish")}
          </Button>
          <Button variant="outline-secondary" size="sm" onClick={reset}>
            {t("common.cancel", "Cancel")}
          </Button>
        </>
      );
      break;
    case "working":
      body = <p>{t("profile.voice.sample.working", "Learning your voice…")}</p>;
      footer = null;
      break;
    case "done":
      body = (
        <p>
          {t(
            "profile.voice.sample.done",
            "Done. In calls, this device now only transcribes your voice.",
          )}
        </p>
      );
      footer = (
        <Button variant="outline-secondary" size="sm" onClick={start}>
          {startLabel}
        </Button>
      );
      break;
    case "error":
      body = <Alert variant="danger">{error}</Alert>;
      footer = (
        <Button variant="outline-secondary" size="sm" onClick={reset}>
          {t("profile.voice.sample.tryAgain", "Try again")}
        </Button>
      );
      break;
    default:
      step satisfies never;
  }

  return (
    <div>
      {body}
      {footer ? <div className="d-flex gap-2 mt-2">{footer}</div> : null}
    </div>
  );
};

export default VoiceSamplePanel;
