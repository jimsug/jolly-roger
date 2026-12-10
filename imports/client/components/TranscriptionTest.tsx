import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import ProgressBar from "react-bootstrap/ProgressBar";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import voiceModelLocation from "../../methods/voiceModelLocation";
import getAudioStream, {
  PREFERRED_AUDIO_DEVICE_STORAGE_KEY,
} from "../getAudioStream";
import { storedCalibration } from "../voice/calibration";
import { transcriberDevice, voiceEngine } from "../voice/capability";
import startMicCapture from "../voice/micCapture";
import Transcriber from "../voice/Transcriber";
import type { TestOutcome } from "../voice/transcriptionTest";
import { micLevel, testOutcome } from "../voice/transcriptionTest";
import UtteranceChunker from "../voice/UtteranceChunker";
import { gateVoiceprint } from "../voice/voiceprint";
import WebSpeechListener from "../voice/WebSpeechListener";

// How long a test runs before it stops itself
const TEST_MS = 3 * 60 * 1000;
// Utterances waiting beyond this many are skipped, as a busy call would
const MAX_WAITING = 3;

type LineBody =
  | (TestOutcome & { ms?: number })
  | { skipped: "not-you" | "busy" };
type Line = { id: number } & LineBody;

type Phase = "intro" | "loading" | "listening" | "stopped" | "error";

const Lines = styled.ol`
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 40vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
`;

const Said = styled.div`
  font-size: 1.05em;
`;

const Detail = styled.div`
  font-size: 0.85em;
  opacity: 0.8;
`;

const Sent = styled.q`
  font-style: italic;
`;

// Talk and see what transcription makes of it, as in a call but sending
// nothing: what it heard, which words might ding, what would have gone to
// the server, and how long each bit took. Like testing a microphone's level,
// for accuracy. Nothing is kept once it's closed.
const TranscriptionTest = ({
  show,
  onHide,
  vocabulary,
}: {
  show: boolean;
  onHide: () => void;
  // The user's own dingwords and aliases, which they can change and try
  // again; with none, it just transcribes
  vocabulary: { words: string[]; aliases: string[] };
}) => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>("intro");
  const [error, setError] = useState<string>();
  const [lines, setLines] = useState<Line[]>([]);
  const [level, setLevel] = useState(0);
  const stopRef = useRef<() => void>(undefined);
  const vocabularyRef = useRef(vocabulary);
  vocabularyRef.current = vocabulary;

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = undefined;
    setLevel(0);
  }, []);

  const close = useCallback(() => {
    stop();
    setLines([]);
    setPhase("intro");
    setError(undefined);
    onHide();
  }, [stop, onHide]);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    setPhase("loading");
    setLines([]);
    setError(undefined);
    const cleanups: (() => void)[] = [];
    // An object so loops see it change
    const run = { stopped: false };
    stopRef.current = () => {
      run.stopped = true;
      cleanups.toReversed().forEach((cleanup) => cleanup());
    };
    let nextId = 0;
    const add = (line: LineBody) =>
      setLines((current) => [...current, { ...line, id: nextId++ }]);
    const outcome = (text: string) =>
      testOutcome(text, vocabularyRef.current, storedCalibration().rewrites);

    void (async () => {
      try {
        const voiceprint = gateVoiceprint();
        const engine = voiceEngine(!!voiceprint);
        if (!engine) {
          throw new Error(
            t(
              "profile.voice.test.needsCheck",
              "This device needs to pass the check first.",
            ),
          );
        }

        let preferred: string | undefined;
        try {
          preferred =
            localStorage.getItem(PREFERRED_AUDIO_DEVICE_STORAGE_KEY) ??
            undefined;
        } catch {
          preferred = undefined;
        }
        const stream = await getAudioStream(preferred);
        cleanups.push(() => stream.getTracks().forEach((tr) => tr.stop()));
        const audioContext = new AudioContext();
        cleanups.push(() => void audioContext.close());

        let onSamples: ((samples: Float32Array) => void) | undefined;
        if (engine === "webspeech") {
          const track = stream.getAudioTracks()[0];
          if (!track) throw new Error("No microphone track");
          const listener = new WebSpeechListener(
            track,
            (text) => add(outcome(text)),
            (failure) => {
              setError(failure);
              setPhase("error");
            },
          );
          listener.start(vocabularyRef.current.words);
          cleanups.push(() => listener.stop());
        } else {
          const location = await voiceModelLocation.callPromise();
          if (!location) {
            throw new Error(
              t(
                "profile.voice.sample.noModel",
                "The speech model isn't installed on this server yet.",
              ),
            );
          }
          let transcriber = new Transcriber();
          cleanups.push(() => transcriber.terminate());
          try {
            await transcriber.load(location.baseUrl, transcriberDevice());
          } catch (e) {
            if (transcriberDevice() !== "webgpu") throw e;
            transcriber.terminate();
            transcriber = new Transcriber();
            await transcriber.load(location.baseUrl, "wasm");
          }
          // One utterance at a time, in order; too many waiting and the
          // oldest are skipped, as a busy call would
          const waiting: Float32Array[] = [];
          let working = false;
          const work = async () => {
            if (working) return;
            working = true;
            while (waiting.length > 0 && !run.stopped) {
              const utterance = waiting.shift()!;
              const result = await transcriber.transcribe(
                [utterance],
                vocabularyRef.current.words,
                voiceprint,
              );
              if (run.stopped) break;
              if (result.dropped > 0 && !result.text) {
                add({ skipped: "not-you" });
              } else if (result.text) {
                add({ ...outcome(result.text), ms: result.ms });
              }
            }
            working = false;
          };
          const chunker = new UtteranceChunker(
            audioContext.sampleRate,
            (audio) => {
              waiting.push(audio);
              while (waiting.length > MAX_WAITING) {
                waiting.shift();
                add({ skipped: "busy" });
              }
              void work().catch((e: unknown) => {
                setError(e instanceof Error ? e.message : String(e));
                setPhase("error");
              });
            },
          );
          onSamples = (samples) => chunker.push(samples);
          cleanups.push(() => chunker.finish());
        }

        if (run.stopped) return;
        const stopCapture = await startMicCapture(
          { audioContext, localStream: stream },
          (samples) => {
            setLevel(micLevel(samples));
            onSamples?.(samples);
          },
        );
        cleanups.unshift(stopCapture);
        const timer = setTimeout(() => {
          stop();
          setPhase("stopped");
        }, TEST_MS);
        cleanups.push(() => clearTimeout(timer));
        if (!run.stopped) setPhase("listening");
      } catch (e) {
        stop();
        setError(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    })();
  }, [stop, t]);

  const finish = useCallback(() => {
    stop();
    setPhase("stopped");
  }, [stop]);

  const words = vocabulary.words.length + vocabulary.aliases.length;

  return (
    <Modal show={show} onHide={close} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>
          {t("profile.voice.test.title", "Try transcription")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>
          {t(
            "profile.voice.test.intro",
            "Talk as you would in a call and see what this device makes of it. Nothing is sent or kept; it all goes when you close this.",
          )}
        </p>
        <p className="small">
          {words > 0
            ? t(
                "profile.voice.test.ownWords",
                "It listens for your own dingwords ({{count}}), so you can say them and see how they come out, what would catch them, and what would have been sent to the server. Change them on this page and try again. In a call it listens for your teammates' words instead.",
                { count: words },
              )
            : t(
                "profile.voice.test.noWords",
                "You have no dingwords, so this just shows what it hears. Add some on this page to see which would be caught.",
              )}
        </p>
        {phase === "error" && error ? (
          <Alert variant="danger">{error}</Alert>
        ) : null}
        {phase === "loading" ? (
          <p>{t("profile.voice.test.loading", "Getting ready…")}</p>
        ) : null}
        {phase === "listening" ? (
          <ProgressBar
            now={level * 100}
            className="mb-3"
            aria-label={t("profile.voice.test.level", "Microphone level")}
          />
        ) : null}
        {lines.length > 0 ? (
          <Lines aria-live="polite">
            {lines.map((line) => (
              <li key={line.id}>
                {"skipped" in line ? (
                  <Detail>
                    {line.skipped === "not-you"
                      ? t(
                          "profile.voice.test.notYou",
                          "Skipped: that didn't sound like your voice sample.",
                        )
                      : t(
                          "profile.voice.test.busy",
                          "Skipped: this device fell behind, as it would in a busy call.",
                        )}
                  </Detail>
                ) : (
                  <>
                    <Said>
                      {line.text}{" "}
                      {line.mightDing.map((word) => (
                        <Badge
                          key={word}
                          bg="warning"
                          text="dark"
                          className="me-1"
                        >
                          {word}
                        </Badge>
                      ))}
                    </Said>
                    <Detail>
                      {[
                        words === 0 ? undefined : line.wouldSend.length > 0 ? (
                          <span key="send">
                            {t("profile.voice.test.wouldSend", "Would send:")}{" "}
                            {line.wouldSend.map((w) => (
                              <Sent key={w}>{w}</Sent>
                            ))}
                          </span>
                        ) : (
                          t(
                            "profile.voice.test.staysHere",
                            "Would stay on this device.",
                          )
                        ),
                        line.ms === undefined
                          ? undefined
                          : t("profile.voice.test.took", "{{seconds}} s", {
                              seconds: (line.ms / 1000).toFixed(1),
                            }),
                      ]
                        .filter((part) => part !== undefined)
                        .flatMap((part, i) => (i > 0 ? [" · ", part] : [part]))}
                    </Detail>
                  </>
                )}
              </li>
            ))}
          </Lines>
        ) : null}
        {phase === "listening" && lines.length === 0 ? (
          <p className="text-muted">
            {t(
              "profile.voice.test.waiting",
              "Listening. Say something, then pause.",
            )}
          </p>
        ) : null}
      </Modal.Body>
      <Modal.Footer>
        {phase === "listening" || phase === "loading" ? (
          <Button onClick={finish} disabled={phase === "loading"}>
            {t("profile.voice.test.stop", "Stop")}
          </Button>
        ) : (
          <Button onClick={start}>
            {phase === "intro"
              ? t("profile.voice.test.start", "Start")
              : t("profile.voice.test.again", "Start again")}
          </Button>
        )}
      </Modal.Footer>
    </Modal>
  );
};

export default TranscriptionTest;
