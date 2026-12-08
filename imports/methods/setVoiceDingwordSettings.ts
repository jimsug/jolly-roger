import { z } from "zod";
import TypedMethod from "./TypedMethod";

// The caller's own voice dingword settings, each left alone when absent.
// Separate from updateProfile so each switch (and the nudge's answers) can
// save on its own, without sending the whole profile.
export const SetVoiceDingwordSettingsArgs = z.strictObject({
  voiceTranscription: z.boolean().optional(),
  voiceDingwords: z.boolean().optional(),
  voiceTranscriptionNudgeDismissed: z.boolean().optional(),
});

export default new TypedMethod<
  z.infer<typeof SetVoiceDingwordSettingsArgs>,
  void
>("Users.methods.setVoiceDingwordSettings");
