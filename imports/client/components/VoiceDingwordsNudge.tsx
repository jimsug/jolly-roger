import { useTracker } from "meteor/react-meteor-data";
import { faMicrophone } from "@fortawesome/free-solid-svg-icons/faMicrophone";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useState } from "react";
import Button from "react-bootstrap/Button";
import Toast from "react-bootstrap/Toast";
import { useTranslation } from "react-i18next";
import Flags from "../../Flags";
import Hunts from "../../lib/models/Hunts";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import voiceDingwordReceivers from "../../methods/voiceDingwordReceivers";
import { useMeteorUser } from "../hooks/useMeteorUser";
import type { DeviceStatus } from "../voice/useDeviceCheck";
import useDeviceCheck, { currentDeviceStatus } from "../voice/useDeviceCheck";
import { megabytes } from "./VoiceDeviceStatus";

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
type NudgeKind = "transcribe" | "receive" | "setUp";

// "Not now" lasts a week on this device, closing the toast lasts the
// session, and "Not on this device" lasts
const snoozeKey = (kind: NudgeKind) => `voiceDingwords.snoozedUntil.${kind}`;
const closedKey = (kind: NudgeKind) => `voiceDingwords.closed.${kind}`;
const dismissedKey = (kind: NudgeKind) => `voiceDingwords.dismissed.${kind}`;

function snoozed(kind: NudgeKind) {
  try {
    return (
      Number(localStorage.getItem(snoozeKey(kind)) ?? 0) > Date.now() ||
      sessionStorage.getItem(closedKey(kind)) === "1" ||
      localStorage.getItem(dismissedKey(kind)) === "1"
    );
  } catch {
    return false;
  }
}

function snooze(kind: NudgeKind, how: "close" | "later" | "forever") {
  try {
    if (how === "close") {
      sessionStorage.setItem(closedKey(kind), "1");
    } else if (how === "later") {
      localStorage.setItem(snoozeKey(kind), String(Date.now() + SNOOZE_MS));
    } else {
      localStorage.setItem(dismissedKey(kind), "1");
    }
  } catch {
    // Without storage it may just ask again
  }
}

// Why a check from the nudge didn't turn listening on, by how it ended
export function whyNotOn(status: DeviceStatus, t: TFunction): string {
  if (status.kind === "unavailable") {
    switch (status.why) {
      case "noModel":
        return t(
          "notification.voiceNudge.noModel",
          "The speech model isn't installed on this server yet, so it stays off here.",
        );
      case "error":
        return t(
          "notification.voiceNudge.checkFailed",
          "The check couldn't run, so it stays off here: {{message}}",
          // Plain text, which React escapes itself
          { message: status.message, interpolation: { escapeValue: false } },
        );
      case "tooSlow":
        return t(
          "notification.voiceNudge.notFastEnough",
          "This device isn't fast enough for it, so it stays off here. You can check again from your profile.",
        );
      default:
        break;
    }
  }
  return t(
    "notification.voiceNudge.notOn",
    "It didn't pass, so it stays off here. Your profile says why.",
  );
}

// Offers voice dingwords on a hunt that allows them (docs/voice-dingwords.md):
// to someone with dingwords, getting voice dings; to someone whose device
// passed the silent pre-screen, transcribing their own voice, when anyone in
// the hunt would get dings from it. Opt-in stays opt-in; this only asks.
// Someone already on for the account, on a device that isn't set up (or
// stopped working in a call), is asked once per device to set it up.
const VoiceDingwordsNudge = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const user = useMeteorUser();
  const state = useTracker(
    () => ({
      allowed:
        !Flags.active("disable.voice_dingwords") &&
        !Flags.active("disable.dingwords") &&
        !!Hunts.findOne(huntId)?.allowVoiceDingwords,
      hasDingwords: (user.dingwords?.length ?? 0) > 0,
      receiveUndecided: user.voiceDingwords === undefined,
      transcribeUndecided:
        user.voiceTranscription === undefined &&
        !user.voiceTranscriptionNudgeDismissed,
      transcribeOn: !!user.voiceTranscription,
    }),
    [huntId, user],
  );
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
  const hide = useCallback(
    (kind: NudgeKind, how: "close" | "later" | "forever") => {
      snooze(kind, how);
      setHidden((h) => new Set([...h, kind]));
    },
    [],
  );
  const [settingUp, setSettingUp] = useState(false);
  const [setUpOutcome, setSetUpOutcome] = useState<string>();
  const setUpDevice = useCallback(() => {
    setSettingUp(true);
    void device.runBenchmark().then((passed) => {
      setSetUpOutcome(
        passed
          ? t(
              "notification.voiceNudge.setUpDone",
              "It's set up. A captions badge on your face in calls shows it's listening, and you can pause it there.",
            )
          : whyNotOn(currentDeviceStatus(), t),
      );
    });
  }, [device, t]);

  // A save that fails says so, where the nudge was
  const [saveError, setSaveError] = useState<string>();
  const save = useCallback(
    (settings: Parameters<typeof setVoiceDingwordSettings.call>[0]) => {
      setVoiceDingwordSettings.call(settings, (error) => {
        if (error) {
          setSaveError(
            t(
              "notification.voiceNudge.saveFailed",
              "Couldn't save that: {{message}}",
              {
                message: error.reason ?? error.message,
                interpolation: { escapeValue: false },
              },
            ),
          );
        }
      });
    },
    [t],
  );

  const turnOnTranscription = useCallback(() => {
    void device.runBenchmark().then((passed) => {
      if (passed) {
        save({ voiceTranscription: true });
        setOutcome(
          t(
            "notification.voiceNudge.on",
            "It's on. A captions badge on your face in calls shows it, and you can pause it there.",
          ),
        );
      } else {
        setOutcome(whyNotOn(currentDeviceStatus(), t));
      }
    });
  }, [device, save, t]);

  if (!state.allowed) return null;

  if (saveError) {
    return (
      <Toast onClose={() => setSaveError(undefined)}>
        <Toast.Header>
          <FontAwesomeIcon icon={faMicrophone} className="me-2" />
          <strong className="me-auto">
            {t("notification.voiceNudge.title", "Voice dingwords")}
          </strong>
        </Toast.Header>
        <Toast.Body>{saveError}</Toast.Body>
      </Toast>
    );
  }

  const offerTranscribe =
    !hidden.has("transcribe") &&
    (state.transcribeUndecided || outcome !== undefined) &&
    receivers &&
    !!device.preScreen?.pass &&
    !device.failed &&
    !snoozed("transcribe");
  const offerSetUp =
    !offerTranscribe &&
    !hidden.has("setUp") &&
    (settingUp ||
      (state.transcribeOn &&
        ((device.status.kind === "notSetUp" && !!device.preScreen?.pass) ||
          device.status.kind === "failed") &&
        !snoozed("setUp")));
  const offerReceive =
    !offerTranscribe &&
    !offerSetUp &&
    !hidden.has("receive") &&
    state.receiveUndecided &&
    state.hasDingwords &&
    !snoozed("receive");

  if (offerTranscribe) {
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
                  "This device can listen for teammates' dingwords while you talk in calls. Your speech is transcribed here and never uploaded. Only the few words around a possible dingword are sent, and only the teammate it's for sees them.",
                )}
              </p>
              {device.checking ? (
                <p>
                  {t(
                    "notification.voiceNudge.checking",
                    "Checking this device (downloads about {{megabytes}} MB)…",
                    { megabytes: megabytes() },
                  )}
                </p>
              ) : (
                <>
                  <p className="small">
                    {t(
                      "notification.voiceNudge.size",
                      "Turning it on checks this device first, which downloads about {{megabytes}} MB.",
                      { megabytes: megabytes() },
                    )}
                  </p>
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
                        save({ voiceTranscriptionNudgeDismissed: true });
                        hide("transcribe", "close");
                      }}
                    >
                      {t("notification.voiceNudge.dontAsk", "Don't ask again")}
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </Toast.Body>
      </Toast>
    );
  }

  if (offerSetUp) {
    const failed = device.status.kind === "failed";
    return (
      <Toast onClose={() => hide("setUp", "close")}>
        <Toast.Header>
          <FontAwesomeIcon icon={faMicrophone} className="me-2" />
          <strong className="me-auto">
            {t("notification.voiceNudge.title", "Voice dingwords")}
          </strong>
        </Toast.Header>
        <Toast.Body>
          {setUpOutcome ?? (
            <>
              <p>
                {failed
                  ? t(
                      "notification.voiceNudge.setUpFailedHere",
                      "You're set to listen for teammates' dingwords, but it stopped working on this device in a call.",
                    )
                  : t(
                      "notification.voiceNudge.setUp",
                      "You're set to listen for teammates' dingwords, but this device isn't set up.",
                    )}
              </p>
              {device.checking ? (
                <p>
                  {t(
                    "notification.voiceNudge.checking",
                    "Checking this device (downloads about {{megabytes}} MB)…",
                    { megabytes: megabytes() },
                  )}
                </p>
              ) : (
                <div className="d-flex gap-2 flex-wrap">
                  <Button size="sm" onClick={setUpDevice}>
                    {failed
                      ? t(
                          "notification.voiceNudge.checkAgain",
                          "Check it again",
                        )
                      : t("notification.voiceNudge.setUpButton", "Set it up")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => hide("setUp", "later")}
                  >
                    {t("notification.voiceNudge.notNow", "Not now")}
                  </Button>
                  <Button
                    size="sm"
                    variant="link"
                    onClick={() => hide("setUp", "forever")}
                  >
                    {t("notification.voiceNudge.notHere", "Not on this device")}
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
          <div className="d-flex gap-2 flex-wrap">
            <Button
              size="sm"
              onClick={() => {
                save({ voiceDingwords: true });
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
            <Button
              size="sm"
              variant="link"
              onClick={() => {
                // Deciding no is deciding: it only asks while undecided
                save({ voiceDingwords: false });
                hide("receive", "close");
              }}
            >
              {t("notification.voiceNudge.dontAsk", "Don't ask again")}
            </Button>
          </div>
        </Toast.Body>
      </Toast>
    );
  }

  return null;
};

export default VoiceDingwordsNudge;
