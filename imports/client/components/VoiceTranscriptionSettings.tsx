import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useId, useMemo, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormSelect from "react-bootstrap/FormSelect";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import Flags from "../../Flags";
import { aliasesFor } from "../../lib/dingwordLogic";
import Hunts from "../../lib/models/Hunts";
import huntsAll from "../../lib/publications/huntsAll";
import voiceDingwordVocabulary from "../../lib/publications/voiceDingwordVocabulary";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import { removeRewrite, storedCalibration } from "../voice/calibration";
import { pickReadingWords } from "../voice/readingScript";
import useDeviceCheck from "../voice/useDeviceCheck";
import {
  deleteVoiceprint,
  setGate,
  storedVoiceprint,
} from "../voice/voiceprint";
import VoiceDingwordVocabulary from "../voiceDingwordVocabulary";
import ReadingCheck from "./ReadingCheck";
import TranscriptionTest from "./TranscriptionTest";
import VoiceDeviceStatus from "./VoiceDeviceStatus";
import { Nested } from "./VoiceDingsReceiveSettings";
import VoiceSampleDialog from "./VoiceSampleDialog";

// The speaking half of voice dingwords (docs/voice-dingwords.md), next to
// the microphone: whether this account listens for teammates' dingwords in
// what it says, and how this device is set up for it. The switch saves as
// it changes; the rest lives in this browser.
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

  // Trying it listens for your own dingwords
  const ownWords = useTracker(() => Meteor.user()?.dingwords ?? [], []);
  const ownAliases = useTracker(() => {
    const user = Meteor.user();
    return (user?.dingwords ?? []).flatMap((word) =>
      user ? aliasesFor(user, word) : [],
    );
  }, []);
  const [reading, setReading] = useState(false);
  useTypedSubscribe(voiceTranscription ? huntsAll : undefined);
  const voiceHunts = useTracker(
    () =>
      Hunts.find(
        {
          _id: { $in: Meteor.user()?.hunts ?? [] },
          allowVoiceDingwords: true,
        },
        { sort: { name: 1 } },
      ).fetch(),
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
  const [testing, setTesting] = useState(false);
  // Read again after a reading or a removal changes it
  const [calibrationVersion, setCalibrationVersion] = useState(0);
  const calibration = useMemo(
    () => storedCalibration(),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- re-read on purpose
    [calibrationVersion, reading],
  );
  const teammateWords = pickReadingWords(huntWords, calibration.calibrated);

  // The voiceprint lives in this browser; read it again after changes
  const [sampling, setSampling] = useState(false);
  const [voiceprintVersion, setVoiceprintVersion] = useState(0);
  const voiceprint = useMemo(
    () => storedVoiceprint(),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- re-read on purpose
    [voiceprintVersion, sampling],
  );
  const [saveError, setSaveError] = useState<string>();

  const save = useCallback(
    (settings: Parameters<typeof setVoiceDingwordSettings.call>[0]) => {
      setSaveError(undefined);
      setVoiceDingwordSettings.call(settings, (err) => {
        if (err) setSaveError(err.message);
      });
    },
    [],
  );

  const checkDevice = useCallback(() => {
    void device.runBenchmark();
  }, [device]);

  if (disabled) {
    return null;
  }

  // The reading and the voice sample both run on whisper
  const whisperPassed = device.canTranscribe && !!device.benchmark?.pass;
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

  return (
    <FormGroup className="mb-3" id="set-up-device">
      {saveError ? <Alert variant="danger">{saveError}</Alert> : null}
      <FormCheck
        id={`${idPrefix}-voice-transcription`}
        type="switch"
        checked={voiceTranscription}
        // Turning it off is always allowed
        disabled={!voiceTranscription && !device.canTranscribe}
        onChange={(e) => save({ voiceTranscription: e.currentTarget.checked })}
        label={t(
          "profile.voice.transcribe",
          "Listen for teammates' dingwords when I talk",
        )}
      />
      <FormText>
        {t(
          "profile.voice.transcribeHelp",
          "Your speech is transcribed on this device and never uploaded. Only the few words around a possible dingword are sent, and only the teammate it's for sees them.",
        )}
      </FormText>
      <Nested>
        <VoiceDeviceStatus
          status={device.status}
          on={voiceTranscription}
          action={
            checkLabel ? (
              <Button variant="secondary" size="sm" onClick={checkDevice}>
                {checkLabel}
              </Button>
            ) : undefined
          }
        />
        <div className="mt-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTesting(true)}
            disabled={device.checking || !device.canTranscribe}
          >
            {t("profile.voice.tryIt", "Try it…")}
          </Button>
        </div>

        {voiceTranscription && device.canTranscribe ? (
          <div className="mt-3">
            <div className="form-label mb-1">
              {t("profile.voice.teammatesRow", "Teammates' words")}
            </div>
            <FormText className="d-block mb-2">
              {t(
                "profile.voice.teachHelp",
                "Read a hunt's dingwords aloud so this device learns how your voice says them. What it learns stays on this device.",
              )}
            </FormText>
            {voiceHunts.length > 1 ? (
              <FormSelect
                className="mb-2"
                value={huntId}
                onChange={(e) => setChosenHunt(e.currentTarget.value)}
                aria-label={t("profile.voice.whichHunt", "Hunt")}
              >
                {voiceHunts.map((hunt) => (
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
                    })}
                    <Button
                      variant="link"
                      size="sm"
                      className="py-0 px-1 align-baseline"
                      aria-label={t(
                        "profile.voice.removeRewrite",
                        "Forget “{{heard}}”",
                        { heard },
                      )}
                      onClick={() => {
                        removeRewrite(heard);
                        setCalibrationVersion((v) => v + 1);
                      }}
                    >
                      ×
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {huntId && teammateWords.length === 0 ? (
              <FormText className="d-block">
                {t(
                  "profile.voice.teachNothing",
                  "Every dingword in this hunt has been read on this device.",
                )}
              </FormText>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={!huntId}
                onClick={() => setReading(true)}
              >
                {t("profile.voice.teach", "Read {{count}} of their words", {
                  count: teammateWords.length,
                })}
              </Button>
            )}
          </div>
        ) : null}

        {voiceTranscription && whisperPassed ? (
          <div className="mt-3">
            <div className="form-label mb-1">
              {t("profile.voice.ownVoiceRow", "Only my voice")}
            </div>
            <FormText className="d-block mb-2">
              {t(
                "profile.voice.sampleHelp",
                "Read a short passage so this device skips other people's speech, like someone else in the room. The sample stays on this device.",
              )}
            </FormText>
            {voiceprint ? (
              <>
                <FormCheck
                  id={`${idPrefix}-voice-gate`}
                  type="switch"
                  checked={voiceprint.gate}
                  onChange={(e) => {
                    setGate(e.currentTarget.checked);
                    setVoiceprintVersion((v) => v + 1);
                  }}
                  label={t(
                    "profile.voice.gate",
                    "Skip speech that isn't my voice",
                  )}
                />
                <FormText className="d-block mb-2">
                  {t(
                    "profile.voice.recordedAt",
                    "Voice sample recorded {{when}}.",
                    {
                      when: new Date(
                        voiceprint.recordedAt,
                      ).toLocaleDateString(),
                    },
                  )}
                </FormText>
                <div className="d-flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSampling(true)}
                  >
                    {t("profile.voice.recordAgain", "Record it again")}
                  </Button>
                  <Button
                    variant="outline-danger"
                    size="sm"
                    onClick={() => {
                      deleteVoiceprint();
                      setVoiceprintVersion((v) => v + 1);
                    }}
                  >
                    {t("profile.voice.deleteSample", "Delete voice sample")}
                  </Button>
                </div>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSampling(true)}
              >
                {t("profile.voice.recordSample", "Record a voice sample")}
              </Button>
            )}
          </div>
        ) : null}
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

      <VoiceSampleDialog show={sampling} onHide={() => setSampling(false)} />

      <TranscriptionTest
        show={testing}
        onHide={() => setTesting(false)}
        vocabulary={{ words: ownWords, aliases: ownAliases }}
      />
      <ReadingCheck
        show={reading}
        onHide={() => setReading(false)}
        mode="teammates"
        words={teammateWords}
        promptWords={huntWords}
      />
    </FormGroup>
  );
};

export default VoiceTranscriptionSettings;
