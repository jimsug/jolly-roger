import { z } from "zod";
import TypedMethod from "./TypedMethod";

export const VoiceDingwordReceiversArgs = z.strictObject({
  huntId: z.string(),
});

// Whether anyone else in the hunt wants voice dings (and has dingwords), so
// nobody is asked to transcribe their voice for no one
export default new TypedMethod<
  z.infer<typeof VoiceDingwordReceiversArgs>,
  boolean
>("ChatNotifications.methods.voiceDingwordReceivers");
