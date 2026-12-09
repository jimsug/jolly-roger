import { z } from "zod";
import { MAX_VOICE_SAMPLE_PASSAGE_LENGTH } from "../lib/voiceSamplePassage";
import TypedMethod from "./TypedMethod";

// Sets the passage people read for a voice sample on this server; blank goes
// back to the built-in one
export const ConfigureVoiceSamplePassageArgs = z.strictObject({
  text: z.string().trim().max(MAX_VOICE_SAMPLE_PASSAGE_LENGTH),
});

export default new TypedMethod<
  z.infer<typeof ConfigureVoiceSamplePassageArgs>,
  void
>("Setup.methods.configureVoiceSamplePassage");
