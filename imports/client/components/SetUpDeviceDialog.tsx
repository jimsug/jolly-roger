import { faCheck } from "@fortawesome/free-solid-svg-icons/faCheck";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useId, useState } from "react";
import Button from "react-bootstrap/Button";
import FormCheck from "react-bootstrap/FormCheck";
import FormSelect from "react-bootstrap/FormSelect";
import FormText from "react-bootstrap/FormText";
import Modal from "react-bootstrap/Modal";
import { useTranslation } from "react-i18next";
import styled, { css } from "styled-components";
import type { StoredCalibration } from "../voice/calibration";
import { removeRewrite } from "../voice/calibration";
import { pickReadingWords } from "../voice/readingScript";
import useDeviceCheck from "../voice/useDeviceCheck";
import type { StoredVoiceprint } from "../voice/voiceprint";
import { deleteVoiceprint, setGate } from "../voice/voiceprint";
import ReadingCheck from "./ReadingCheck";
import TranscriptionTest from "./TranscriptionTest";
import {
  DeviceStatusLine,
  megabytes,
  sampleMegabytes,
} from "./VoiceDeviceStatus";
import { RemoveButton } from "./VoiceDingsReceiveSettings";
import VoiceSamplePanel from "./VoiceSamplePanel";

const Steps = styled.ol`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const Step = styled.li`
  display: flex;
  gap: 0.75rem;
  padding: 0.5rem 0;
`;

const Marker = styled.span<{ $state: "done" | "active" | "waiting" }>`
  flex: 0 0 auto;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
  font-weight: 600;
  border: 2px solid var(--bs-border-color);
  color: var(--bs-secondary-color);
  ${({ $state }) =>
    $state === "done" &&
    css`
      background: var(--bs-success);
      border-color: var(--bs-success);
      color: #fff;
    `}
  ${({ $state }) =>
    $state === "active" &&
    css`
      border-color: var(--bs-primary);
      color: var(--bs-primary);
    `}
`;

const StepBody = styled.div`
  flex: 1 1 auto;
  min-width: 0;
`;

const StepTitle = styled.button`
  display: block;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  text-align: start;
  font-weight: 600;

  &:disabled {
    color: var(--bs-secondary-color);
  }

  &:not(:disabled):hover {
    text-decoration: underline;
  }
`;

const Optional = styled.span`
  font-weight: normal;
  color: var(--bs-secondary-color);
`;

const STEPS = ["check", "try", "read", "sample"] as const;
export type SetUpStep = (typeof STEPS)[number];

// Setting up this device to listen for teammates' dingwords
// (docs/voice-dingwords.md), as one dialog of four steps where only the
// first, the check, is needed: then trying it, reading your dingwords aloud
// and recording a voice sample, each of which can be done later. Each step's
// microphone and transcriber only run while it's showing. Give it a new key
// for each opening, to start it afresh.
const SetUpDeviceDialog = ({
  show,
  onHide,
  startAt,
  onCheck,
  transcribing,
  ownWords,
  ownAliases,
  hunts,
  huntId,
  onChooseHunt,
  huntWords,
  calibration,
  voiceprint,
  onLocalChange,
}: {
  show: boolean;
  onHide: () => void;
  startAt: SetUpStep;
  // Runs the check, from the click
  onCheck: () => void;
  // Whether the account listens for teammates' dingwords
  transcribing: boolean;
  ownWords: string[];
  ownAliases: string[];
  // Hunts that allow voice dingwords, and the chosen one's words
  hunts: { _id: string; name: string }[];
  huntId: string | undefined;
  onChooseHunt: (huntId: string) => void;
  huntWords: string[];
  // What's kept in this browser, and to say it changed
  calibration: StoredCalibration;
  voiceprint: StoredVoiceprint | undefined;
  onLocalChange: () => void;
}) => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const device = useDeviceCheck();
  const [active, setActive] = useState<SetUpStep>(startAt);
  const [left, setLeft] = useState<Set<SetUpStep>>(new Set());
  const [read, setRead] = useState(false);
  const [whose, setWhose] = useState<"own" | "teammates">("own");

  const ready = device.status.kind === "ready";
  // Reading aloud and the voice sample run on whisper
  const whisper = ready && device.benchmark?.pass === true;
  const available = (step: SetUpStep) => {
    switch (step) {
      case "check":
        return true;
      case "try":
        return ready;
      default:
        return whisper;
    }
  };
  const done = (step: SetUpStep) => {
    switch (step) {
      case "check":
        return ready;
      case "try":
        return left.has("try");
      case "read":
        return read;
      case "sample":
        return !!voiceprint;
      default:
        return step satisfies never;
    }
  };
  const go = (step: SetUpStep) => {
    setLeft((l) => new Set([...l, active]));
    setActive(step);
  };
  const index = STEPS.indexOf(active);
  const next = STEPS[index + 1];

  const waitingLine = (step: SetUpStep) => {
    if (available(step)) return undefined;
    if (ready) {
      return t(
        "profile.voice.setup.needsFaster",
        "This needs a faster device: this one uses your browser's own speech recognition.",
      );
    }
    return t(
      "profile.voice.setup.needsCheck",
      "This needs the check to pass first.",
    );
  };

  let checkLabel: string | undefined;
  switch (device.status.kind) {
    case "checking":
      break;
    case "notSetUp":
      checkLabel = t("profile.voice.check", "Check this device");
      break;
    case "unavailable":
      checkLabel =
        device.status.why === "probablyTooSlow"
          ? t("profile.voice.checkAnyway", "Check anyway")
          : t("profile.voice.checkAgain", "Check again");
      break;
    default:
      checkLabel = t("profile.voice.checkAgain", "Check again");
  }

  const teammateWords = pickReadingWords(huntWords, calibration.calibrated);
  const offerTeammates = transcribing && hunts.length > 0;
  const reading = offerTeammates ? whose : "own";

  const panels: Record<SetUpStep, React.ReactNode> = {
    check: (
      <>
        <div className="mb-2">
          <DeviceStatusLine status={device.status} on={transcribing} />
        </div>
        {checkLabel ? (
          <Button
            variant={ready ? "outline-secondary" : "primary"}
            size="sm"
            onClick={onCheck}
          >
            {checkLabel}
          </Button>
        ) : null}
      </>
    ),
    try: (
      <TranscriptionTest
        vocabulary={{ words: ownWords, aliases: ownAliases }}
      />
    ),
    read: (
      <>
        {offerTeammates ? (
          <fieldset className="mb-2">
            <legend className="visually-hidden">
              {t("profile.voice.setup.whose", "Whose dingwords")}
            </legend>
            <FormCheck
              inline
              type="radio"
              id={`${idPrefix}-read-own`}
              name={`${idPrefix}-whose`}
              checked={whose === "own"}
              onChange={() => setWhose("own")}
              label={t("profile.voice.setup.readOwn", "Mine")}
            />
            <FormCheck
              inline
              type="radio"
              id={`${idPrefix}-read-teammates`}
              name={`${idPrefix}-whose`}
              checked={whose === "teammates"}
              onChange={() => setWhose("teammates")}
              label={t("profile.voice.setup.readTeammates", "Teammates'")}
            />
          </fieldset>
        ) : null}
        {reading === "teammates" ? (
          <>
            {hunts.length > 1 ? (
              <FormSelect
                size="sm"
                className="mb-2"
                value={huntId}
                onChange={(e) => onChooseHunt(e.currentTarget.value)}
                aria-label={t("profile.voice.whichHunt", "Hunt")}
              >
                {hunts.map((hunt) => (
                  <option key={hunt._id} value={hunt._id}>
                    {hunt.name}
                  </option>
                ))}
              </FormSelect>
            ) : null}
            {calibration.rewrites.length > 0 ? (
              <ul className="list-unstyled mb-2">
                {calibration.rewrites.map(({ heard, word }) => (
                  <li key={heard}>
                    {t("profile.voice.rewrite", "“{{heard}}” → {{word}}", {
                      heard,
                      word,
                      interpolation: { escapeValue: false },
                    })}
                    <RemoveButton
                      variant="link"
                      size="sm"
                      className="p-0 align-baseline"
                      aria-label={t(
                        "profile.voice.removeRewrite",
                        "Forget “{{heard}}”",
                        { heard, interpolation: { escapeValue: false } },
                      )}
                      onClick={() => {
                        removeRewrite(heard);
                        onLocalChange();
                      }}
                    >
                      ×
                    </RemoveButton>
                  </li>
                ))}
              </ul>
            ) : null}
            {teammateWords.length === 0 ? (
              <FormText className="d-block">
                {t(
                  "profile.voice.teachNothing",
                  "Every dingword in this hunt has been read on this device.",
                )}
              </FormText>
            ) : (
              <ReadingCheck
                key={`teammates-${huntId}`}
                mode="teammates"
                words={teammateWords}
                promptWords={huntWords}
                onRead={() => {
                  setRead(true);
                  onLocalChange();
                }}
              />
            )}
          </>
        ) : ownWords.length === 0 ? (
          <FormText className="d-block">
            {t(
              "profile.voice.setup.noDingwords",
              "You have no dingwords to read yet.",
            )}
          </FormText>
        ) : (
          <ReadingCheck
            key="own"
            mode="own"
            words={pickReadingWords(ownWords)}
            promptWords={ownWords}
            onRead={() => setRead(true)}
          />
        )}
      </>
    ),
    sample: (
      <>
        {voiceprint ? (
          <div className="mb-2">
            <FormCheck
              id={`${idPrefix}-voice-gate`}
              type="switch"
              checked={voiceprint.gate}
              onChange={(e) => {
                setGate(e.currentTarget.checked);
                onLocalChange();
              }}
              label={t("profile.voice.gate", "Skip speech that isn't my voice")}
              aria-describedby={`${idPrefix}-voice-gate-help`}
            />
            <FormText className="d-block" id={`${idPrefix}-voice-gate-help`}>
              {t(
                "profile.voice.recordedAt",
                "Voice sample recorded {{when}}.",
                {
                  when: new Date(voiceprint.recordedAt).toLocaleDateString(
                    undefined,
                    { day: "numeric", month: "short", year: "numeric" },
                  ),
                },
              )}{" "}
              <Button
                variant="link"
                size="sm"
                className="p-0 align-baseline text-danger"
                onClick={() => {
                  deleteVoiceprint();
                  onLocalChange();
                }}
              >
                {t("profile.voice.deleteSample", "Delete it")}
              </Button>
            </FormText>
          </div>
        ) : null}
        <VoiceSamplePanel
          onSaved={onLocalChange}
          startLabel={
            voiceprint
              ? t("profile.voice.recordAgain", "Record it again")
              : t("profile.voice.recordSample", "Record a voice sample")
          }
        />
      </>
    ),
  };

  const titles: Record<SetUpStep, string> = {
    check: t("profile.voice.setup.check", "Check it's fast enough"),
    try: t("profile.voice.setup.try", "Try it"),
    read: t("profile.voice.setup.read", "Read your dingwords"),
    sample: t("profile.voice.setup.sample", "Only my voice"),
  };
  const helps: Record<SetUpStep, string> = {
    check: t(
      "profile.voice.setup.checkHelp",
      "It times this device on a short clip. The first time, it downloads about {{megabytes}} MB.",
      { megabytes: megabytes() },
    ),
    try: t(
      "profile.voice.setup.tryHelp",
      "Talk as you would in a call and see what it hears. Nothing is sent or kept. Here it listens for your own dingwords; in calls it listens for your teammates'.",
    ),
    read: t(
      "profile.voice.setup.readHelp",
      "Read a few sentences aloud to find out how your dingwords come out, and keep what they come out as.",
    ),
    sample: t(
      "profile.voice.setup.sampleHelp",
      "Read a short passage so this device skips other people's speech, like someone else in the room. The sample stays on this device. The first one downloads about {{megabytes}} MB more.",
      { megabytes: sampleMegabytes() },
    ),
  };

  return (
    <Modal
      show={show}
      onHide={onHide}
      size="lg"
      fullscreen="sm-down"
      backdrop="static"
    >
      <Modal.Header closeButton>
        <Modal.Title>
          {t("profile.voice.setup.title", "Set up this device")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>
          {t(
            "profile.voice.setup.intro",
            "Only the first step is needed. The others make it more accurate, and you can do them later from your profile.",
          )}
        </p>
        <Steps>
          {STEPS.map((step, i) => {
            const isActive = step === active;
            const isDone = done(step);
            let marker: "done" | "active" | "waiting" = "waiting";
            if (isDone && !isActive) marker = "done";
            else if (isActive) marker = "active";
            return (
              <Step key={step} aria-current={isActive ? "step" : undefined}>
                <Marker $state={marker} aria-hidden>
                  {marker === "done" ? (
                    <FontAwesomeIcon icon={faCheck} />
                  ) : (
                    i + 1
                  )}
                </Marker>
                <StepBody>
                  <StepTitle
                    type="button"
                    disabled={isActive || !available(step)}
                    onClick={() => go(step)}
                  >
                    {titles[step]}
                    {step !== "check" ? (
                      <Optional>
                        {" "}
                        {t("profile.voice.setup.optional", "(optional)")}
                      </Optional>
                    ) : null}
                    {isDone && !isActive ? (
                      <span className="visually-hidden">
                        {" "}
                        {t("profile.voice.setup.done", "(done)")}
                      </span>
                    ) : null}
                  </StepTitle>
                  <FormText className="d-block mb-1">
                    {isActive
                      ? helps[step]
                      : (waitingLine(step) ?? helps[step])}
                  </FormText>
                  {isActive ? panels[step] : null}
                </StepBody>
              </Step>
            );
          })}
        </Steps>
      </Modal.Body>
      <Modal.Footer className="justify-content-between">
        <Button variant="secondary" onClick={onHide}>
          {ready
            ? t("profile.voice.setup.doneForNow", "Done for now")
            : t("common.close", "Close")}
        </Button>
        {next ? (
          <Button disabled={!available(next)} onClick={() => go(next)}>
            {t("profile.voice.setup.next", "Next")}
          </Button>
        ) : (
          <Button onClick={onHide}>{t("common.done", "Done")}</Button>
        )}
      </Modal.Footer>
    </Modal>
  );
};

export default SetUpDeviceDialog;
