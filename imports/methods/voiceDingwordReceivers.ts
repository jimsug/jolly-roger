import z from "zod";
import TypedMethod from "./TypedMethod";

// Whether anyone else in the hunt wants voice dings (and has dingwords), so
// nobody is asked to transcribe their voice for no one
export default new TypedMethod(
  "ChatNotifications.methods.voiceDingwordReceivers",
  z.tuple([z.strictObject({ huntId: z.string() })]),
  z.boolean(),
);
