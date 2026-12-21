import { useContext } from "react";
import { useTranslation } from "react-i18next";
import {
  SelfTranscribingBadge,
  selfVoiceLine,
  selfVoiceTopUpLine,
} from "../../VoiceTranscriptionBadge";
import { CallVoiceContext } from "./CallVoiceContext";

// Under the mute and deafen lines in the user's own tooltip: whether their
// speech is being transcribed, and any new dingwords worth a top-up reading
export const SelfVoiceTooltipLines = () => {
  const voice = useContext(CallVoiceContext);
  const { t } = useTranslation();
  if (!voice) {
    return null;
  }
  const line = selfVoiceLine(voice.status, t);
  const topUp = selfVoiceTopUpLine(voice.newWords, t);
  return (
    <>
      {line && <div>{line}</div>}
      {topUp && <div>{topUp}</div>}
    </>
  );
};

// On the user's own face, with the muted and deafened tiles
export const SelfVoiceBadge = () => {
  const voice = useContext(CallVoiceContext);
  if (!voice) {
    return null;
  }
  return (
    <SelfTranscribingBadge
      status={voice.status}
      onPause={voice.pauseForCall}
      onResume={voice.resume}
    />
  );
};
