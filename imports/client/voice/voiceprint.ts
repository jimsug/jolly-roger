import { VOICE_MODEL_PREFIX } from "../../lib/voiceModel";
import type { Voiceprint } from "./speakerScore";

// The own-voice gate's voiceprint (docs/voice-dingwords.md): biometric, so
// it's kept in this browser only, never sent anywhere, and deletable. It
// depends on the microphone as well as the voice, so each device has its
// own. One recorded with another version of the speaker model is ignored.
export type StoredVoiceprint = {
  model: string;
  voiceprint: Voiceprint;
  recordedAt: string;
  // Whether utterances that aren't this voice are dropped
  gate: boolean;
};

const STORAGE_KEY = "voiceDingwords.voiceprint";

export function storedVoiceprint(): StoredVoiceprint | undefined {
  try {
    const stored = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null",
    ) as StoredVoiceprint | null;
    return stored?.model === VOICE_MODEL_PREFIX ? stored : undefined;
  } catch {
    return undefined;
  }
}

function store(value: StoredVoiceprint | undefined) {
  try {
    if (value) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Without storage there's no gate
  }
}

export function saveVoiceprint(voiceprint: Voiceprint) {
  store({
    model: VOICE_MODEL_PREFIX,
    voiceprint,
    recordedAt: new Date().toISOString(),
    gate: true,
  });
}

export function setGate(gate: boolean) {
  const current = storedVoiceprint();
  if (current) store({ ...current, gate });
}

export function deleteVoiceprint() {
  store(undefined);
}

// The voiceprint to gate on, when the gate is on
export function gateVoiceprint(): Voiceprint | undefined {
  const current = storedVoiceprint();
  return current?.gate ? current.voiceprint : undefined;
}
