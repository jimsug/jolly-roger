import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { DEFAULT_VOICE_SAMPLE_PASSAGE } from "../../lib/voiceSamplePassage";
import voiceModelLocation from "../../methods/voiceModelLocation";
import voiceSamplePassage from "../../methods/voiceSamplePassage";
import { transcriberDevice } from "../voice/capability";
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
// into a voiceprint for the own-voice gate, on this device
const VoiceSampleDialog = ({
  show,
  onHide,
}: {
  show: boolean;
  onHide: () => void;
}) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>("intro");
  // This server's own passage, if it set one
  const [passage, setPassage] = useState<string>();
  const [error, setError] = useState<string>();
  const recorder = useRef<ReadingRecorder | undefined>(undefined);
  const transcriber = useRef<Transcriber | undefined>(undefined);
  const loaded = useRef<Promise<unknown> | undefined>(undefined);

  const cleanUp = useCallback(() => {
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

  const close = useCallback(() => {
    cleanUp();
    setStep("intro");
    setError(undefined);
    onHide();
  }, [cleanUp, onHide]);

  const start = useCallback(() => {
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
        transcriber.current = new Transcriber();
        loaded.current = transcriber.current.load(
          location.baseUrl,
          transcriberDevice(),
        );
        recorder.current = await recordReading();
        setStep("reading");
      } catch (e) {
        fail(e);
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
      } catch (e) {
        fail(e);
      }
    })();
  }, [cleanUp, fail]);

  let body;
  let footer;
  switch (step) {
    case "intro":
      body = (
        <p>
          {t(
            "profile.voice.sample.intro",
            "Read a short passage aloud, the way you'd talk in a call. It becomes a voiceprint on this device, so that it only transcribes you and not other people near your microphone. The voiceprint never leaves this device, and you can delete it.",
          )}
        </p>
      );
      footer = (
        <>
          <Button variant="secondary" onClick={close}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button onClick={start}>
            {t("profile.voice.sample.start", "Start")}
          </Button>
        </>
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
        <Button onClick={finish}>
          {t("profile.voice.sample.finish", "Finish")}
        </Button>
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
      footer = <Button onClick={close}>{t("common.done", "Done")}</Button>;
      break;
    case "error":
      body = <Alert variant="danger">{error}</Alert>;
      footer = (
        <Button variant="secondary" onClick={close}>
          {t("common.close", "Close")}
        </Button>
      );
      break;
    default:
      step satisfies never;
  }

  return (
    <Modal show={show} onHide={close} backdrop="static">
      <Modal.Header closeButton>
        <Modal.Title>
          {t("profile.voice.sample.title", "Record a voice sample")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>{body}</Modal.Body>
      {footer ? <Modal.Footer>{footer}</Modal.Footer> : null}
    </Modal>
  );
};

export default VoiceSampleDialog;
