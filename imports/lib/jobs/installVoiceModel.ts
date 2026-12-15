import { z } from "zod";
import TypedJob from "./TypedJob";

// Copies the voice dingword model files into the image bucket
const installVoiceModel = new TypedJob("voice.installModel", {
  args: z.object({}),
  resultSchema: z.object({
    filesTotal: z.number(),
    filesCompleted: z.number(),
  }),
  maxAttempts: 3,
});

export default installVoiceModel;
