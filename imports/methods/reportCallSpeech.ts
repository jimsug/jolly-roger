import z from "zod";
import TypedMethod from "./TypedMethod";

// The most a single report may carry. A window is the few words around one
// possible dingword in the speaker's own transcript, never the transcript.
export const MAX_SPEECH_WINDOWS = 4;
export const MAX_SPEECH_WINDOW_WORDS = 40;
const MAX_SPEECH_WINDOW_CHARS = 300;

// Speech transcribed on the caller's own device in a puzzle call, checked
// for hunt-mates' dingwords. The words are never logged or kept, beyond the
// window a match is in going to the person it dinged.
export default new TypedMethod(
  "ChatNotifications.methods.reportCallSpeech",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
      puzzleId: z.string(),
      windows: z
        .string()
        .max(MAX_SPEECH_WINDOW_CHARS)
        .refine(
          (window) =>
            window.trim().split(/\s+/).length <= MAX_SPEECH_WINDOW_WORDS,
        )
        .array()
        .min(1)
        .max(MAX_SPEECH_WINDOWS),
    }),
  ]),
  z.void(),
  { sensitiveArgs: true },
);
