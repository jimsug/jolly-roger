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
import { VOICE_MODEL_DOWNLOAD_BYTES } from "../../lib/voiceModel";
import setDingwordAliases from "../../methods/setDingwordAliases";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import { removeRewrite, storedCalibration } from "../voice/calibration";
import { BENCHMARK_MAX_RTF } from "../voice/capability";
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
import VoiceSampleDialog from "./VoiceSampleDialog";

// The voice dingword settings on your own profile (docs/voice-dingwords.md).
// Each switch saves as soon as it changes.
const VoiceDingwordSettings = () => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const { voiceTranscription, voiceDingwords, nudgeDismissed, disabled } =
    useTracker(() => {
      const user = Meteor.user();
      return {
        voiceTranscription: !!user?.voiceTranscription,
        voiceDingwords: !!user?.voiceDingwords,
        nudgeDismissed: !!user?.voiceTranscriptionNudgeDismissed,
        disabled:
          Flags.active("disable.voice_dingwords") ||
          Flags.active("disable.dingwords"),
      };
    }, []);
  const device = useDeviceCheck();

  // Reading dingwords aloud: the user's own, or a hunt's for this device
  const ownWords = useTracker(() => Meteor.user()?.dingwords ?? [], []);
  const ownAliases = useTracker(() => {
    const user = Meteor.user();
    return (user?.dingwords ?? [])
      .map((word) => ({ word, aliases: user ? aliasesFor(user, word) : [] }))
      .filter((a) => a.aliases.length > 0);
  }, []);
  const [reading, setReading] = useState<"own" | "teammates">();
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
  const huntAliases = useTracker(
    () =>
      (huntId ? VoiceDingwordVocabulary.findOne(huntId)?.aliases : []) ?? [],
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

  const saveAliases = useCallback((dingword: string, aliases: string[]) => {
    setSaveError(undefined);
    setDingwordAliases.call({ dingword, aliases }, (err) => {
      if (err) setSaveError(err.message);
    });
  }, []);

  const checkDevice = useCallback(() => {
    void device.runBenchmark();
  }, [device]);

  if (disabled) {
    return null;
  }

  // The reading and the voice sample both run on whisper
  const whisperPassed = device.canTranscribe && !!device.benchmark?.pass;
  const megabytes = Math.round(VOICE_MODEL_DOWNLOAD_BYTES / 1e6);
  const deviceUnsuited = device.preScreen && !device.preScreen.pass;
  let deviceLine: string | undefined;
  if (device.checking) {
    deviceLine = t(
      "profile.voice.checking",
      "Checking this device (the first time downloads about {{megabytes}} MB)…",
      { megabytes },
    );
  } else if (device.failed) {
    deviceLine = t(
      "profile.voice.failed",
      "Listening stopped working on this device in a call. Check it again to turn it back on.",
    );
  } else if (device.webSpeech?.pass && !device.benchmark?.pass) {
    deviceLine = t(
      "profile.voice.passedWebSpeech",
      "Whisper is too slow here, but your browser's own speech recognition runs on this device and heard the test clip, so it'll use that. It doesn't work with a voice sample.",
    );
  } else if (device.benchmark) {
    const seconds = (device.benchmark.ms / 1000).toFixed(1);
    deviceLine = device.benchmark.pass
      ? device.benchmark.device === "webgpu"
        ? t(
            "profile.voice.passedGpu",
            "This device is fast enough: its GPU transcribed 11 seconds of speech in {{seconds}} s.",
            { seconds },
          )
        : t(
            "profile.voice.passed",
            "This device is fast enough: it transcribed 11 seconds of speech in {{seconds}} s.",
            { seconds },
          )
      : t(
          "profile.voice.notPassed",
          "This device isn't fast enough: it took {{seconds}} s to transcribe 11 seconds of speech (it needs under {{limit}} s).",
          { seconds, limit: (11 * BENCHMARK_MAX_RTF).toFixed(1) },
        );
  } else if (deviceUnsuited) {
    deviceLine = t(
      "profile.voice.unsuited",
      "This device probably can't keep up: it {{reason}}.",
      { reason: device.preScreen?.reason },
    );
  }

  return (
    <section className="mt-3">
      <h2>{t("profile.voice.heading", "Voice dingwords")}</h2>
      <p>
        {t(
          "profile.voice.intro",
          "In hunts that allow it, your dingwords can also be listened for in puzzle calls. A teammate's own device transcribes what they say, and only the few words around a match are sent on, to the person it's for. It's best effort: it runs when a device has room, so some things said in calls won't produce a ding.",
        )}
      </p>
      {saveError ? <Alert variant="danger">{saveError}</Alert> : null}

      <FormGroup className="mb-3">
        <FormCheck
          id={`${idPrefix}-voice-dingwords`}
          type="switch"
          checked={voiceDingwords}
          onChange={(e) => save({ voiceDingwords: e.currentTarget.checked })}
          label={t(
            "profile.voice.receive",
            "Tell me when someone says one of my dingwords in a call",
          )}
        />
        <FormText>
          {t(
            "profile.voice.receiveHelp",
            "Not while you're in that call yourself, since you heard it.",
          )}
        </FormText>
      </FormGroup>

      <FormGroup className="mb-3">
        <FormCheck
          id={`${idPrefix}-voice-transcription`}
          type="switch"
          checked={voiceTranscription}
          // Turning it off is always allowed
          disabled={!voiceTranscription && !device.canTranscribe}
          onChange={(e) =>
            save({ voiceTranscription: e.currentTarget.checked })
          }
          label={t(
            "profile.voice.transcribe",
            "Listen for teammates' dingwords in what I say in calls",
          )}
        />
        <FormText>
          {t(
            "profile.voice.transcribeHelp",
            "Your speech is transcribed on this device and never uploaded. While it's on, a captions badge on your own face in the call shows it, and you can pause it for a call from there.",
          )}
        </FormText>
        {deviceLine ? <div className="mt-2">{deviceLine}</div> : null}
        {device.error ? (
          <Alert variant="warning" className="mt-2">
            {device.error}
          </Alert>
        ) : null}
        <div className="mt-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={checkDevice}
            disabled={device.checking}
          >
            {t("profile.voice.check", "Check this device")}
          </Button>{" "}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTesting(true)}
            disabled={device.checking || !device.canTranscribe}
          >
            {t("profile.voice.tryIt", "Try transcription")}
          </Button>
        </div>
        {nudgeDismissed && !voiceTranscription ? (
          <FormText>
            {t(
              "profile.voice.notAsking",
              "You asked not to be offered this when visiting a hunt.",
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
      </FormGroup>

      <h3 className="h5 mt-4">
        {t("profile.voice.heardHeading", "How your dingwords are heard")}
      </h3>
      <p>
        {t(
          "profile.voice.heardHelp",
          "Some words come out of transcription as something else (a name as “shavon”, say). Read your dingwords aloud to find out, and keep what they come out as so it still counts.",
        )}
      </p>
      {ownAliases.length > 0 ? (
        <ul>
          {ownAliases.map(({ word, aliases }) => (
            <li key={word}>
              <strong>{word}</strong>{" "}
              {t("profile.voice.alsoMatches", "also matches")}{" "}
              {aliases.map((alias) => (
                <span key={alias} className="me-2">
                  “{alias}”
                  <Button
                    variant="link"
                    size="sm"
                    className="p-0 ms-1 align-baseline"
                    aria-label={t(
                      "profile.voice.removeAlias",
                      "Remove “{{alias}}”",
                      { alias },
                    )}
                    onClick={() =>
                      saveAliases(
                        word,
                        aliases.filter((a) => a !== alias),
                      )
                    }
                  >
                    ×
                  </Button>
                </span>
              ))}
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        disabled={!whisperPassed || ownWords.length === 0}
        onClick={() => setReading("own")}
      >
        {t("profile.voice.readOwn", "Read my dingwords")}
      </Button>
      {!whisperPassed ? (
        <FormText className="d-block">
          {t(
            "profile.voice.readNeedsWhisper",
            "This needs a device where whisper passed the check above.",
          )}
        </FormText>
      ) : null}

      {voiceTranscription && device.canTranscribe ? (
        <>
          <h3 className="h5 mt-4">
            {t(
              "profile.voice.teachHeading",
              "Teach this device teammates' words",
            )}
          </h3>
          <p>
            {t(
              "profile.voice.teachHelp",
              "Read a hunt's dingwords aloud so this device knows how your voice gets them wrong. What it learns stays on this device.",
            )}
          </p>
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
            <ul>
              {calibration.rewrites.map(({ heard, word }) => (
                <li key={heard}>
                  {t(
                    "profile.voice.rewrite",
                    "“{{heard}}” is read as {{word}}",
                    {
                      heard,
                      word,
                    },
                  )}
                  <Button
                    variant="link"
                    size="sm"
                    className="p-0 ms-1 align-baseline"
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
              onClick={() => setReading("teammates")}
            >
              {t("profile.voice.teach", "Read {{count}} of their words", {
                count: teammateWords.length,
              })}
            </Button>
          )}
        </>
      ) : null}

      {voiceTranscription && whisperPassed ? (
        <>
          <h3 className="h5 mt-4">
            {t("profile.voice.ownHeading", "Only transcribe my voice")}
          </h3>
          <p>
            {t(
              "profile.voice.ownHelp",
              "With a short voice sample, this device skips speech that isn't yours, such as someone else in the room. The sample becomes a voiceprint kept on this device only; it never leaves it.",
            )}
          </p>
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
                    when: new Date(voiceprint.recordedAt).toLocaleDateString(),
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
        </>
      ) : null}

      <VoiceSampleDialog show={sampling} onHide={() => setSampling(false)} />

      <TranscriptionTest
        show={testing}
        onHide={() => setTesting(false)}
        ownWordsOnly={!voiceTranscription}
        vocabulary={
          voiceTranscription
            ? { words: huntWords, aliases: huntAliases }
            : {
                words: ownWords,
                aliases: ownAliases.flatMap(({ aliases }) => aliases),
              }
        }
      />
      <ReadingCheck
        show={reading !== undefined}
        onHide={() => setReading(undefined)}
        mode={reading ?? "own"}
        words={
          reading === "teammates" ? teammateWords : pickReadingWords(ownWords)
        }
        promptWords={reading === "teammates" ? huntWords : ownWords}
      />
    </section>
  );
};

export default VoiceDingwordSettings;
