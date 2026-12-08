import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { faMicrophone } from "@fortawesome/free-solid-svg-icons/faMicrophone";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useCallback, useEffect, useState } from "react";
import Button from "react-bootstrap/Button";
import Toast from "react-bootstrap/Toast";
import { useTranslation } from "react-i18next";
import Flags from "../../Flags";
import Hunts from "../../lib/models/Hunts";
import { VOICE_MODEL_DOWNLOAD_BYTES } from "../../lib/voiceModel";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import voiceDingwordReceivers from "../../methods/voiceDingwordReceivers";
import useDeviceCheck from "../voice/useDeviceCheck";

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
type NudgeKind = "transcribe" | "receive";

// "Not now" lasts a week on this device; closing the toast lasts the session
const snoozeKey = (kind: NudgeKind) => `voiceDingwords.snoozedUntil.${kind}`;
const closedKey = (kind: NudgeKind) => `voiceDingwords.closed.${kind}`;

function snoozed(kind: NudgeKind) {
  try {
    return (
      Number(localStorage.getItem(snoozeKey(kind)) ?? 0) > Date.now() ||
      sessionStorage.getItem(closedKey(kind)) === "1"
    );
  } catch {
    return false;
  }
}

function snooze(kind: NudgeKind, forSession: boolean) {
  try {
    if (forSession) {
      sessionStorage.setItem(closedKey(kind), "1");
    } else {
      localStorage.setItem(snoozeKey(kind), String(Date.now() + SNOOZE_MS));
    }
  } catch {
    // Without storage it may just ask again
  }
}

// Offers voice dingwords on a hunt that allows them (docs/voice-dingwords.md):
// to someone with dingwords, getting voice dings; to someone whose device
// passed the silent pre-screen, transcribing their own voice, when anyone in
// the hunt would get dings from it. Opt-in stays opt-in; this only asks.
const VoiceDingwordsNudge = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const state = useTracker(() => {
    const user = Meteor.user();
    return {
      allowed:
        !Flags.active("disable.voice_dingwords") &&
        !Flags.active("disable.dingwords") &&
        !!Hunts.findOne(huntId)?.allowVoiceDingwords,
      hasDingwords: (user?.dingwords?.length ?? 0) > 0,
      receiveUndecided: user?.voiceDingwords === undefined,
      transcribeUndecided:
        user?.voiceTranscription === undefined &&
        !user?.voiceTranscriptionNudgeDismissed,
    };
  }, [huntId]);
  // The silent pre-screen only runs in hunts that allow voice dingwords
  const device = useDeviceCheck({ prescreen: state.allowed });

  // Only worth asking someone to transcribe if somebody would hear of it
  const [receivers, setReceivers] = useState(false);
  useEffect(() => {
    if (!state.allowed || !state.transcribeUndecided) return undefined;
    let cancelled = false;
    voiceDingwordReceivers
      .callPromise({ huntId })
      .then((result) => {
        if (!cancelled) setReceivers(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [huntId, state.allowed, state.transcribeUndecided]);

  const [hidden, setHidden] = useState<Set<NudgeKind>>(new Set());
  const [outcome, setOutcome] = useState<string>();
  const hide = useCallback((kind: NudgeKind, how: "close" | "later") => {
    snooze(kind, how === "close");
    setHidden((h) => new Set([...h, kind]));
  }, []);

  const turnOnTranscription = useCallback(() => {
    void device.runBenchmark().then((passed) => {
      if (passed) {
        setVoiceDingwordSettings.call({ voiceTranscription: true });
        setOutcome(
          t(
            "notification.voiceNudge.on",
            "It's on. Others in a call will see a captions badge on your face, and you can pause it there.",
          ),
        );
      } else {
        setOutcome(
          t(
            "notification.voiceNudge.notFastEnough",
            "This device isn't fast enough for it, so it stays off. You can check again from your profile.",
          ),
        );
      }
    });
  }, [device, t]);

  if (!state.allowed) return null;

  const offerTranscribe =
    !hidden.has("transcribe") &&
    (state.transcribeUndecided || outcome !== undefined) &&
    receivers &&
    !!device.preScreen?.pass &&
    !device.failed &&
    !snoozed("transcribe");
  const offerReceive =
    !offerTranscribe &&
    !hidden.has("receive") &&
    state.receiveUndecided &&
    state.hasDingwords &&
    !snoozed("receive");

  if (offerTranscribe) {
    const megabytes = Math.round(VOICE_MODEL_DOWNLOAD_BYTES / 1e6);
    return (
      <Toast onClose={() => hide("transcribe", "close")}>
        <Toast.Header>
          <FontAwesomeIcon icon={faMicrophone} className="me-2" />
          <strong className="me-auto">
            {t("notification.voiceNudge.title", "Voice dingwords")}
          </strong>
        </Toast.Header>
        <Toast.Body>
          {outcome ?? (
            <>
              <p>
                {t(
                  "notification.voiceNudge.transcribe",
                  "This device can listen for teammates' dingwords while you talk in calls. Your speech is transcribed on this device and never uploaded; only the few words around a match are sent, to the person it's for. Others in the call will see a captions badge on your face.",
                )}
              </p>
              {device.checking ? (
                <p>
                  {t(
                    "notification.voiceNudge.checking",
                    "Checking this device (downloads about {{megabytes}} MB)…",
                    { megabytes },
                  )}
                </p>
              ) : (
                <div className="d-flex gap-2 flex-wrap">
                  <Button size="sm" onClick={turnOnTranscription}>
                    {t("notification.voiceNudge.turnOn", "Turn on")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => hide("transcribe", "later")}
                  >
                    {t("notification.voiceNudge.notNow", "Not now")}
                  </Button>
                  <Button
                    size="sm"
                    variant="link"
                    onClick={() => {
                      setVoiceDingwordSettings.call({
                        voiceTranscriptionNudgeDismissed: true,
                      });
                      hide("transcribe", "close");
                    }}
                  >
                    {t("notification.voiceNudge.dontAsk", "Don't ask again")}
                  </Button>
                </div>
              )}
            </>
          )}
        </Toast.Body>
      </Toast>
    );
  }

  if (offerReceive) {
    return (
      <Toast onClose={() => hide("receive", "close")}>
        <Toast.Header>
          <FontAwesomeIcon icon={faMicrophone} className="me-2" />
          <strong className="me-auto">
            {t("notification.voiceNudge.title", "Voice dingwords")}
          </strong>
        </Toast.Header>
        <Toast.Body>
          <p>
            {t(
              "notification.voiceNudge.receive",
              "Get dingwords from calls too? When a teammate who has turned it on says one of your dingwords in a call you're not in, you'll get a notification with what they said.",
            )}
          </p>
          <div className="d-flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                setVoiceDingwordSettings.call({ voiceDingwords: true });
                hide("receive", "close");
              }}
            >
              {t("notification.voiceNudge.turnOn", "Turn on")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => hide("receive", "later")}
            >
              {t("notification.voiceNudge.notNow", "Not now")}
            </Button>
          </div>
        </Toast.Body>
      </Toast>
    );
  }

  return null;
};

export default VoiceDingwordsNudge;
