import { faClosedCaptioning } from "@fortawesome/free-solid-svg-icons/faClosedCaptioning";
import { faClosedCaptioningSlash } from "@fortawesome/free-solid-svg-icons/faClosedCaptioningSlash";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { TFunction } from "i18next";
import type React from "react";
import { useId } from "react";
import Button from "react-bootstrap/Button";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Popover from "react-bootstrap/Popover";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { useMeteorUserId } from "../hooks/useMeteorUser";
import type { VoiceTranscriptionStatus } from "../voice/useVoiceTranscription";

// The corner of your own face in a call while your device is transcribing
// you for voice dingwords (docs/voice-dingwords.md). Only you see it: it
// only ever concerns your own speech. Bottom left; muted and deafened have
// the right-hand corners.
export const TranscribingIcon = styled.span<{ $paused?: boolean }>`
  font-size: 9px;
  width: 15px;
  height: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: absolute;
  left: 0;
  bottom: 0;

  /* Above the speaking spectrum drawn over the face, which, unlike the
     muted and deafened corners, it shows alongside */
  z-index: 1;
  background: white;
  border-top-right-radius: 6px;
  border: 0.5px solid ${({ theme }) => theme.colors.deafenedIconBorder};
  color: ${({ $paused, theme }) => ($paused ? theme.colors.mutedIconText : theme.colors.callStateIcon)};
`;

// The clickable corner itself, above the speaking spectrum like the icon
// sitting inside it, and bigger than it so it's a fair target
const SelfBadgeButton = styled.button`
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 1;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;

  & > span {
    left: 0;
    bottom: 0;
  }
`;

// Where this device gets set up: the profile, which opens the set-up there
export const setUpDeviceHref = (userId: string) =>
  `/users/${userId}#set-up-device`;

// What the badge on your own face means, for its tooltip
export function selfVoiceLine(
  status: VoiceTranscriptionStatus,
  t: TFunction,
): string | undefined {
  switch (status) {
    case "idle":
      return t(
        "audio.voice.idle",
        "Nobody outside this call wants voice dings right now, so your device isn't listening.",
      );
    case "loading":
      return t(
        "audio.voice.loading",
        "Getting ready to listen for teammates' dingwords.",
      );
    case "listening":
      return t(
        "audio.voice.listening",
        "Your device is listening for teammates' dingwords. The corner badge pauses it for this call.",
      );
    case "paused-busy":
      return t(
        "audio.voice.pausedBusy",
        "Dingword listening is paused while your device is busy.",
      );
    case "paused-by-you":
      return t(
        "audio.voice.pausedByYou",
        "You paused dingword listening for this call. The corner badge resumes it.",
      );
    case "off-busy":
      return t(
        "audio.voice.offBusy",
        "Dingword listening is off for this call: your device has been too busy.",
      );
    case "failed":
      return t(
        "audio.voice.failed",
        "Dingword listening stopped working on this device. Check it again from your profile.",
      );
    case "not-set-up":
      return t(
        "audio.voice.notSetUp",
        "Not listening: this device isn't set up. Set it up from your profile after the call.",
      );
    case "unavailable":
      return undefined;
    default:
      return status satisfies never;
  }
}

// The nudge to read teammates' newer dingwords, for the same tooltip
export function selfVoiceTopUpLine(
  newWords: number,
  t: TFunction,
): string | undefined {
  if (newWords === 0) return undefined;
  return t(
    "audio.voice.topUp",
    "Teammate dingwords new since your reading: {{count}}. Read them from your profile after the call so they're heard right.",
    { count: newWords },
  );
}

// The badge on your own face: shows the state, and pauses or resumes for
// this call
export const SelfTranscribingBadge = ({
  status,
  onPause,
  onResume,
}: {
  status: VoiceTranscriptionStatus;
  onPause: () => void;
  onResume: () => void;
}) => {
  const { t } = useTranslation();
  const popoverId = useId();
  const userId = useMeteorUserId();
  if (status === "unavailable") {
    return null;
  }
  const active = status === "listening" || status === "loading";
  let label: string;
  let action: React.ReactNode = null;
  switch (status) {
    case "listening":
    case "loading":
      label = t("audio.voice.listeningLabel", "Listening for dingwords");
      action = (
        <Button size="sm" variant="outline-secondary" onClick={onPause}>
          {t("audio.voice.pause", "Pause for this call")}
        </Button>
      );
      break;
    case "paused-by-you":
      label = t("audio.voice.pausedLabel", "Listening for dingwords paused");
      action = (
        <Button size="sm" onClick={onResume}>
          {t("audio.voice.resume", "Resume listening")}
        </Button>
      );
      break;
    case "not-set-up":
    case "failed":
      // On for the account, but this device can't: say so, muted, rather
      // than show nothing, and point at where to fix it
      label = t(
        "audio.voice.notListening",
        "Not listening for dingwords on this device",
      );
      action = (
        <a href={setUpDeviceHref(userId)} target="_blank" rel="noopener">
          {status === "failed"
            ? t("audio.voice.checkAgain", "Check this device again")
            : t("audio.voice.setUp", "Set up this device")}
        </a>
      );
      break;
    default:
      label = t("audio.voice.notNowLabel", "Not listening for dingwords now");
  }
  // A tap or click explains it, so it doesn't rely on hovering
  return (
    <OverlayTrigger
      trigger="click"
      rootClose
      placement="top"
      overlay={
        <Popover id={popoverId}>
          <Popover.Body>
            <p className={action ? "mb-2" : "mb-0"}>
              {selfVoiceLine(status, t)}
            </p>
            {action}
          </Popover.Body>
        </Popover>
      }
    >
      <SelfBadgeButton type="button" aria-label={label}>
        <TranscribingIcon $paused={!active}>
          <FontAwesomeIcon
            icon={active ? faClosedCaptioning : faClosedCaptioningSlash}
          />
        </TranscribingIcon>
      </SelfBadgeButton>
    </OverlayTrigger>
  );
};
