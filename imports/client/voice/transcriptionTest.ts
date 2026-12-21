import {
  dingwordsMatchingMessage,
  foldDingwordText,
} from "../../lib/fork/dingwordMatch";
import type { Rewrite } from "./calibration";
import { applyRewrites } from "./calibration";
import speechWindows from "./speechWindows";

// What one transcribed utterance would have done in a call, for the
// transcription test on the profile: the text after the speaker's rewrites,
// the words it might ding for, and what would have been sent to the server
// (nothing, if no word is near). Matching here is open, like the prefilter,
// so "might": the server's check goes by each person's own settings.
export type TestOutcome = {
  text: string;
  mightDing: string[];
  wouldSend: string[];
};

export function testOutcome(
  transcript: string,
  vocabulary: { words: string[]; aliases: string[] },
  rewrites: Rewrite[],
): TestOutcome {
  const text = applyRewrites(transcript, rewrites).trim();
  const folded = foldDingwordText(text);
  const mightDing = [...vocabulary.words, ...vocabulary.aliases].filter(
    (word) =>
      dingwordsMatchingMessage(
        folded,
        { dingwords: [word], dingwordsOpenMatch: true },
        { folded: true },
      ).length > 0,
  );
  return {
    text,
    mightDing,
    wouldSend: speechWindows(text, [
      ...vocabulary.words,
      ...vocabulary.aliases,
    ]),
  };
}

// The microphone's level for a meter, 0 to 1, from a block of samples
export function micLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const s of samples) sum += s * s;
  // Speech sits around 0.02 to 0.1 RMS; scale so talking fills most of it
  return Math.min(1, Math.sqrt(sum / samples.length) * 8);
}
