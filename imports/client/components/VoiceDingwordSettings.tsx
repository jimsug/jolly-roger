import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { useCallback, useId, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import FormCheck from "react-bootstrap/FormCheck";
import FormGroup from "react-bootstrap/FormGroup";
import FormText from "react-bootstrap/FormText";
import { useTranslation } from "react-i18next";
import Flags from "../../Flags";
import { VOICE_MODEL_DOWNLOAD_BYTES } from "../../lib/voiceModel";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import { BENCHMARK_MAX_RTF } from "../voice/capability";
import useDeviceCheck from "../voice/useDeviceCheck";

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
  } else if (device.benchmark) {
    const seconds = (device.benchmark.ms / 1000).toFixed(1);
    deviceLine = device.benchmark.pass
      ? t(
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
    </section>
  );
};

export default VoiceDingwordSettings;
