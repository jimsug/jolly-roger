import z from "zod";
import { MAX_VOICE_SAMPLE_PASSAGE_LENGTH } from "../lib/voiceSamplePassage";
import TypedMethod from "./TypedMethod";

// Sets the passage people read for a voice sample on this server; blank goes
// back to the built-in one
export default new TypedMethod(
  "Setup.methods.configureVoiceSamplePassage",
  z.tuple([
    z.strictObject({
      text: z.string().trim().max(MAX_VOICE_SAMPLE_PASSAGE_LENGTH),
    }),
  ]),
  z.void(),
);
