import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Button from "react-bootstrap/Button";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import Flags from "../../Flags";
import { aliasesFor, foldDingwordText } from "../../lib/fork/dingwordMatch";
import Hunts from "../../lib/models/Hunts";
import huntsAll from "../../lib/publications/huntsAll";
import voiceDingwordVocabulary from "../../lib/publications/voiceDingwordVocabulary";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import { storedCalibration } from "../voice/calibration";
import useDeviceCheck from "../voice/useDeviceCheck";
import { storedVoiceprint } from "../voice/voiceprint";
import VoiceDingwordVocabulary from "../voiceDingwordVocabulary";
import SaveStatus, { LabelRow, useSaveStatus } from "./SaveStatus";
import type { SetUpStep } from "./SetUpDeviceDialog";
import SetUpDeviceDialog from "./SetUpDeviceDialog";
import VoiceDeviceStatus, { StatusRow } from "./VoiceDeviceStatus";
import { Nested } from "./VoiceDingsReceiveSettings";

// The badge in a call links here to set up the device
const SET_UP_HASH = "#set-up-device";

// The speaking half of voice dingwords (docs/voice-dingwords.md), next to
// the microphone: whether this account listens for teammates' dingwords in
// what it says, where this device stands, and one way in to setting it up.
// The switch saves as it changes, but only turns on where the device is set
// up: anywhere else it starts the check, and turns on once that passes.
const VoiceTranscriptionSettings = () => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const { voiceTranscription, nudgeDismissed, disabled } = useTracker(() => {
    const user = Meteor.user();
    return {
      voiceTranscription: !!user?.voiceTranscription,
      nudgeDismissed: !!user?.voiceTranscriptionNudgeDismissed,
      disabled:
        Flags.active("disable.voice_dingwords") ||
        Flags.active("disable.dingwords"),
    };
  }, []);
  const device = useDeviceCheck();

  // Trying it, and reading aloud, use your own dingwords
  const ownWords = useTracker(() => Meteor.user()?.dingwords ?? [], []);
  const ownAliases = useTracker(() => {
    const user = Meteor.user();
    return (user?.dingwords ?? []).flatMap((word) =>
      user ? aliasesFor(user, word) : [],
    );
  }, []);

  // Teammates' words, from the hunts that allow voice dingwords
  useTypedSubscribe(voiceTranscription ? huntsAll : undefined);
  const voiceHunts = useTracker(
    () =>
      Hunts.find(
        {
          _id: { $in: Meteor.user()?.hunts ?? [] },
          allowVoiceDingwords: true,
        },
        { sort: { name: 1 } },
      )
        .fetch()
        .map(({ _id, name }) => ({ _id, name })),
    [],
  );
  const [chosenHunt, setChosenHunt] = useState<string>();
  const huntId = chosenHunt ?? voiceHunts[0]?._id;
  useTypedSubscribe(
    voiceTranscription && huntId ? voiceDingwordVocabulary : undefined,
    { huntId: huntId ?? "" },
  );
  const huntWords = useTracker(
    () => (huntId ? VoiceDingwordVocabulary.findOne(huntId)?.words : []) ?? [],
    [huntId],
  );

  // What's kept in this browser; read again after the dialog changes it
  const [localVersion, setLocalVersion] = useState(0);
  const onLocalChange = useCallback(() => setLocalVersion((v) => v + 1), []);
  const calibration = useMemo(
    () => storedCalibration(),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- re-read on purpose
    [localVersion],
  );
  const voiceprint = useMemo(
    () => storedVoiceprint(),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- re-read on purpose
    [localVersion],
  );

  const [saveStatus, track] = useSaveStatus();
  const save = useCallback(
    (settings: Parameters<typeof setVoiceDingwordSettings.call>[0]) =>
      track((done) => setVoiceDingwordSettings.call(settings, done)),
    [track],
  );

  // A new key each time it opens, so it starts afresh
  const [dialog, setDialog] = useState<{ key: number; startAt: SetUpStep }>();
  const [opened, setOpened] = useState(0);
  const openDialog = useCallback(
    (startAt: SetUpStep) => {
      setDialog({ key: opened + 1, startAt });
      setOpened((n) => n + 1);
    },
    [opened],
  );
  // Turning it on from the switch carries through the dialog: a check that
  // passes there turns it on, as the nudge's does
  const [turnOnWhenPassed, setTurnOnWhenPassed] = useState(false);
  const check = useCallback(
    (turnOn: boolean) => {
      void device.runBenchmark().then((passed) => {
        if (passed && turnOn) save({ voiceTranscription: true });
      });
    },
    [device, save],
  );

  const onSwitch = useCallback(
    (on: boolean) => {
      if (!on || device.canTranscribe) {
        save({ voiceTranscription: on });
        return;
      }
      // Started from the click, which installing the browser's speech
      // recognition needs
      check(true);
      setTurnOnWhenPassed(true);
      openDialog("check");
    },
    [device.canTranscribe, save, check, openDialog],
  );

  // Arriving from the call badge's link
  useEffect(() => {
    if (window.location.hash === SET_UP_HASH) {
      openDialog("check");
      document.querySelector(SET_UP_HASH)?.scrollIntoView();
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  if (disabled) {
    return null;
  }

  const recordedOn = voiceprint
    ? new Date(voiceprint.recordedAt).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
      })
    : undefined;
  let ownVoiceLine: string;
  if (!voiceprint) {
    ownVoiceLine = t("profile.voice.ownVoiceNone", "No voice sample");
  } else if (voiceprint.gate) {
    ownVoiceLine = t(
      "profile.voice.ownVoiceOn",
      "On, from a sample recorded {{date}}",
      { date: recordedOn },
    );
  } else {
    ownVoiceLine = t(
      "profile.voice.ownVoiceOff",
      "Off, sample recorded {{date}}",
      { date: recordedOn },
    );
  }
  const read = new Set(calibration.calibrated);
  const unread = new Set(
    huntWords.map(foldDingwordText).filter((w) => !read.has(w)),
  ).size;
  const teammatesParts: string[] = [];
  if (voiceTranscription && huntId && huntWords.length > 0) {
    teammatesParts.push(
      unread > 0
        ? t("profile.voice.teammatesUnread", "{{count}} not read yet", {
            count: unread,
          })
        : t("profile.voice.teammatesAllRead", "All read"),
    );
  }
  if (calibration.rewrites.length > 0) {
    teammatesParts.push(
      t("profile.voice.fixesKept", "{{count}} fixes kept", {
        count: calibration.rewrites.length,
      }),
    );
  }
  const teammatesLine =
    teammatesParts.join(" · ") ||
    t("profile.voice.teammatesNone", "None read yet");

  const needsSetUp =
    voiceTranscription &&
    (device.status.kind === "notSetUp" || device.status.kind === "failed");

  return (
    <FormGroup className="mb-4" id="set-up-device">
      <LabelRow>
        <FormCheck
          id={`${idPrefix}-voice-transcription`}
          type="switch"
          checked={voiceTranscription}
          onChange={(e) => onSwitch(e.currentTarget.checked)}
          label={t(
            "profile.voice.transcribe",
            "Listen for teammates' dingwords when I talk",
          )}
          aria-describedby={`${idPrefix}-transcribe-help ${idPrefix}-device-status`}
        />
        <SaveStatus state={saveStatus} />
      </LabelRow>
      <FormText id={`${idPrefix}-transcribe-help`}>
        {t(
          "profile.voice.transcribeHelp",
          "Your speech is transcribed on this device and never uploaded. Only the few words around a possible dingword are sent, and only the teammate it's for sees them.",
        )}
      </FormText>
      <Nested>
        <VoiceDeviceStatus
          status={device.status}
          on={voiceTranscription}
          id={`${idPrefix}-device-status`}
        >
          <StatusRow label={t("profile.voice.ownVoiceRow", "Only my voice")}>
            {ownVoiceLine}
          </StatusRow>
          <StatusRow
            label={t("profile.voice.teammatesRow", "Teammates' words")}
          >
            {teammatesLine}
          </StatusRow>
        </VoiceDeviceStatus>
        <Button
          className="mt-2"
          variant={needsSetUp ? "primary" : "outline-secondary"}
          size="sm"
          onClick={() => {
            setTurnOnWhenPassed(false);
            openDialog("check");
          }}
        >
          {t("profile.voice.setUp", "Set up this device…")}
        </Button>
      </Nested>
      {nudgeDismissed && !voiceTranscription ? (
        <FormText className="d-block mt-2">
          {t(
            "profile.voice.notAsking",
            "You asked not to be offered this in hunts.",
          )}{" "}
          <Button
            variant="link"
            size="sm"
            className="p-0 align-baseline"
            onClick={() => save({ voiceTranscriptionNudgeDismissed: false })}
          >
            {t("profile.voice.askAgain", "Offer it again")}
          </Button>
        </FormText>
      ) : null}

      <SetUpDeviceDialog
        key={dialog?.key ?? 0}
        show={!!dialog}
        onHide={() => setDialog(undefined)}
        startAt={dialog?.startAt ?? "check"}
        onCheck={() => check(turnOnWhenPassed)}
        transcribing={voiceTranscription}
        ownWords={ownWords}
        ownAliases={ownAliases}
        hunts={voiceHunts}
        huntId={huntId}
        onChooseHunt={setChosenHunt}
        huntWords={huntWords}
        calibration={calibration}
        voiceprint={voiceprint}
        onLocalChange={onLocalChange}
      />
    </FormGroup>
  );
};

export default VoiceTranscriptionSettings;
