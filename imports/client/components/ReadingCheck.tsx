import { Meteor } from "meteor/meteor";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { aliasesFor } from "../../lib/dingwordLogic";
import setDingwordAliases from "../../methods/setDingwordAliases";
import voiceModelLocation from "../../methods/voiceModelLocation";
import { addRewrite, markCalibrated } from "../voice/calibration";
import { transcriberDevice } from "../voice/capability";
import type { ReadingResult } from "../voice/readingScript";
import { buildReading, judgeReading } from "../voice/readingScript";
import type { ReadingRecorder } from "../voice/recordReading";
import recordReading from "../voice/recordReading";
import Transcriber from "../voice/Transcriber";

const Sentence = styled.p`
  font-size: 1.5rem;
  line-height: 1.4;
  margin: 1.5rem 0;
`;

const Progress = styled.div`
  font-size: 0.85em;
  opacity: 0.7;
`;

const ResultList = styled.ul`
  padding-left: 1.25rem;

  li {
    margin-bottom: 0.75rem;
  }
`;

type Step =
  | { kind: "intro" }
  | { kind: "reading"; index: number }
  | { kind: "transcribing" }
  | { kind: "results"; results: ReadingResult[] }
  | { kind: "error"; message: string };

// Reading a few dingwords aloud to find which come out wrong for this
// speaker (docs/voice-dingwords.md, "Calibration"). "own" reads the user's
// own dingwords, and a mishearing becomes an alias every speaker's matching
// uses; "teammates" reads a hunt's vocabulary, and a mishearing becomes a
// rewrite on this device only.
const ReadingCheck = ({
  show,
  onHide,
  mode,
  words,
  promptWords,
}: {
  show: boolean;
  onHide: () => void;
  mode: "own" | "teammates";
  words: string[];
  // The vocabulary the transcriber is prompted with, as in a call
  promptWords: string[];
}) => {
  const { t } = useTranslation();
  const sentences = useMemo(() => buildReading(words), [words]);
  const [step, setStep] = useState<Step>({ kind: "intro" });
  const [done, setDone] = useState<Set<string>>(new Set());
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

  const close = useCallback(() => {
    cleanUp();
    setStep({ kind: "intro" });
    setDone(new Set());
    onHide();
  }, [cleanUp, onHide]);

  const start = useCallback(() => {
    void (async () => {
      try {
        // The model loads while the sentences are read
        const location = await voiceModelLocation.callPromise();
        if (!location) {
          throw new Error(
            t(
              "profile.voice.reading.noModel",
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
        setStep({ kind: "reading", index: 0 });
      } catch (e) {
        cleanUp();
        setStep({
          kind: "error",
          message: e instanceof Error ? e.message : String(e),
        });
      }
    })();
  }, [cleanUp, t]);

  const next = useCallback(() => {
    if (step.kind !== "reading" || !recorder.current) return;
    if (step.index + 1 < sentences.length) {
      recorder.current.next();
      setStep({ kind: "reading", index: step.index + 1 });
      return;
    }
    const segments = recorder.current.finish();
    recorder.current = undefined;
    setStep({ kind: "transcribing" });
    void (async () => {
      try {
        await loaded.current;
        const transcripts: string[] = [];
        for (const segment of segments) {
          const { text } = await transcriber.current!.transcribe(
            [segment],
            promptWords,
          );
          transcripts.push(text);
        }
        cleanUp();
        const results = judgeReading(sentences, transcripts);
        // A word counts as read once the reading taught something about
        // it; an unclear one is offered again next time
        if (mode === "teammates") {
          markCalibrated(
            results.filter((r) => r.kind !== "unclear").map((r) => r.word),
          );
        }
        setStep({ kind: "results", results });
      } catch (e) {
        cleanUp();
        setStep({
          kind: "error",
          message: e instanceof Error ? e.message : String(e),
        });
      }
    })();
  }, [step, sentences, promptWords, cleanUp, mode]);

  const keep = useCallback(
    (result: ReadingResult & { kind: "misheard" }) => {
      if (mode === "own") {
        const user = Meteor.user();
        setDingwordAliases.call({
          dingword: result.word,
          aliases: [
            ...(user ? aliasesFor(user, result.word) : []),
            result.heard,
          ],
        });
      } else {
        addRewrite(result.heard, result.word);
      }
      setDone((d) => new Set([...d, result.word]));
    },
    [mode],
  );

  let body;
  let footer;
  switch (step.kind) {
    case "intro":
      body = (
        <>
          <p>
            {mode === "own"
              ? t(
                  "profile.voice.reading.introOwn",
                  "Read {{count}} short sentences aloud, each with one of your dingwords. Any word that comes out wrong the same way twice can then be matched by how it comes out, in everyone's calls.",
                  { count: sentences.length },
                )
              : t(
                  "profile.voice.reading.introTeammates",
                  "Read {{count}} short sentences aloud, each with one of your teammates' dingwords. Any word your voice gets wrong the same way twice can then be fixed on this device.",
                  { count: sentences.length },
                )}
          </p>
          <p>
            {t(
              "profile.voice.reading.howTo",
              "Read each one the way you'd say it in a call, then press Next. The recording stays on this device and is thrown away once transcribed.",
            )}
          </p>
        </>
      );
      footer = (
        <>
          <Button variant="secondary" onClick={close}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button onClick={start}>
            {t("profile.voice.reading.start", "Start")}
          </Button>
        </>
      );
      break;
    case "reading":
      body = (
        <>
          <Progress>
            {t(
              "profile.voice.reading.progress",
              "Sentence {{n}} of {{total}}",
              {
                n: step.index + 1,
                total: sentences.length,
              },
            )}
          </Progress>
          <Sentence>{sentences[step.index]?.text}</Sentence>
        </>
      );
      footer = (
        <>
          <Button variant="secondary" onClick={close}>
            {t("common.cancel", "Cancel")}
          </Button>
          <Button onClick={next}>
            {step.index + 1 < sentences.length
              ? t("profile.voice.reading.next", "Next")
              : t("profile.voice.reading.finish", "Finish")}
          </Button>
        </>
      );
      break;
    case "transcribing":
      body = (
        <p>
          {t(
            "profile.voice.reading.transcribing",
            "Transcribing what you read…",
          )}
        </p>
      );
      footer = null;
      break;
    case "results":
      body = (
        <ResultList>
          {step.results.map((result) => (
            <li key={result.word}>
              <strong>{result.word}</strong>{" "}
              {result.kind === "heard" &&
                t("profile.voice.reading.heard", "came out right.")}
              {result.kind === "unclear" &&
                (result.heard.length > 0
                  ? t(
                      "profile.voice.reading.unclearAs",
                      "came out differently each time ({{heard}}), so there's nothing to learn from it.",
                      { heard: result.heard.map((h) => `“${h}”`).join(", ") },
                    )
                  : t(
                      "profile.voice.reading.unclear",
                      "couldn't be picked out of what was heard. Try reading it again.",
                    ))}
              {result.kind === "misheard" && (
                <>
                  {t(
                    "profile.voice.reading.misheard",
                    "came out as “{{heard}}” both times.",
                    { heard: result.heard },
                  )}{" "}
                  {done.has(result.word) ? (
                    t("profile.voice.reading.kept", "Kept.")
                  ) : (
                    <>
                      <Button size="sm" onClick={() => keep(result)}>
                        {mode === "own"
                          ? t(
                              "profile.voice.reading.keepAlias",
                              "Also match “{{heard}}”",
                              {
                                heard: result.heard,
                              },
                            )
                          : t(
                              "profile.voice.reading.keepRewrite",
                              "Fix it on this device",
                            )}
                      </Button>
                      <div className="form-text">
                        {t(
                          "profile.voice.reading.caveat",
                          "Only if people wouldn't say “{{heard}}” for something else.",
                          { heard: result.heard },
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ResultList>
      );
      footer = <Button onClick={close}>{t("common.done", "Done")}</Button>;
      break;
    case "error":
      body = <Alert variant="danger">{step.message}</Alert>;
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
          {mode === "own"
            ? t(
                "profile.voice.reading.titleOwn",
                "How your dingwords are heard",
              )
            : t(
                "profile.voice.reading.titleTeammates",
                "Teach this device teammates' words",
              )}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>{body}</Modal.Body>
      {footer ? <Modal.Footer>{footer}</Modal.Footer> : null}
    </Modal>
  );
};

export default ReadingCheck;
