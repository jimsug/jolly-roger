import { createContext } from "react";
import type { VoiceTranscriptionControls } from "../../../voice/useVoiceTranscription";

// The user's own voice transcription while in the call, for the slots in
// CallSection's SelfBox. CallSection provides it from the voice prop
// ChatPeople gives it, so it doesn't thread through Callers and SelfBox.
export const CallVoiceContext = createContext<
  VoiceTranscriptionControls | undefined
>(undefined);
