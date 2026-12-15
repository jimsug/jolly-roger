import { faClosedCaptioning } from "@fortawesome/free-solid-svg-icons/faClosedCaptioning";
import { faClosedCaptioningSlash } from "@fortawesome/free-solid-svg-icons/faClosedCaptioningSlash";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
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
// sitting inside it
const SelfBadgeButton = styled.button`
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 1;
  width: 15px;
  height: 14px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;

  & > span {
    left: 0;
    bottom: 0;
  }
`;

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
        "Your device is listening for teammates' dingwords. Click the corner badge to pause for this call.",
      );
    case "paused-busy":
      return t(
        "audio.voice.pausedBusy",
        "Dingword listening is paused while your device is busy.",
      );
    case "paused-by-you":
      return t(
        "audio.voice.pausedByYou",
        "You paused dingword listening for this call. Click the corner badge to resume.",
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
  if (status === "unavailable") {
    return null;
  }
  const active = status === "listening" || status === "loading";
  const pausedByYou = status === "paused-by-you";
  const icon = (
    <TranscribingIcon $paused={!active}>
      <FontAwesomeIcon
        icon={active ? faClosedCaptioning : faClosedCaptioningSlash}
      />
    </TranscribingIcon>
  );
  if (!active && !pausedByYou) {
    return icon;
  }
  return (
    <SelfBadgeButton
      type="button"
      onClick={pausedByYou ? onResume : onPause}
      aria-label={
        pausedByYou
          ? t("audio.voice.resume", "Resume listening for dingwords")
          : t("audio.voice.pause", "Pause listening for dingwords")
      }
    >
      {icon}
    </SelfBadgeButton>
  );
};
