// Messages between the page and the transcriber worker

import type { Voiceprint } from "./speakerScore";

// Where whisper runs: the CPU (WebAssembly, the floor everything is sized
// for) or the GPU, where the device check found it faster
export type TranscriberDevice = "wasm" | "webgpu";

export type TranscriberRequest =
  | { type: "load"; baseUrl: string; device: TranscriberDevice }
  | {
      type: "transcribe";
      id: number;
      // 16 kHz mono utterances, transcribed as one input (joined with short
      // silences), so a backlog costs about as much as one utterance
      utterances: Float32Array[];
      vocabulary: string[];
      // With one, utterances that aren't this speaker are dropped first
      voiceprint?: Voiceprint;
    }
  // Makes a voiceprint from 16 kHz recordings of one speaker
  | { type: "enrol"; id: number; recordings: Float32Array[] };

export type TranscriberResponse =
  | { type: "loaded"; loadMs: number }
  | {
      type: "result";
      id: number;
      text: string;
      ms: number;
      // Utterances the own-voice gate dropped as someone else
      dropped: number;
    }
  | { type: "enrolled"; id: number; voiceprint: Voiceprint }
  | { type: "error"; id?: number; message: string };

export const TRANSCRIBER_SAMPLE_RATE = 16000;
// Whisper hears at most this much at once
export const TRANSCRIBER_MAX_SECONDS = 30;
// The silence put between utterances transcribed together
export const UTTERANCE_GAP_SECONDS = 0.2;

// Joins utterances into one input, with a short silence between each
export function joinUtterances(utterances: Float32Array[]): Float32Array {
  const gap = Math.round(TRANSCRIBER_SAMPLE_RATE * UTTERANCE_GAP_SECONDS);
  const length =
    utterances.reduce((total, u) => total + u.length, 0) +
    gap * Math.max(0, utterances.length - 1);
  const joined = new Float32Array(length);
  let offset = 0;
  utterances.forEach((u, i) => {
    if (i > 0) offset += gap;
    joined.set(u, offset);
    offset += u.length;
  });
  return joined;
}

// The vocabulary as whisper's "previous text" prompt. Whisper only takes
// about 224 prompt tokens, so when the list is long, the longest words (the
// rarest, and the likeliest to come out wrong unprompted) go first and the
// rest are left out.
export function vocabularyPrompt(
  vocabulary: string[],
  tokenCount: (text: string) => number,
  maxTokens = 200,
): string {
  const words = [...new Set(vocabulary)].toSorted(
    (a, b) => b.length - a.length || a.localeCompare(b),
  );
  const kept: string[] = [];
  for (const word of words) {
    const candidate = ` ${[...kept, word].join(", ")}.`;
    if (tokenCount(candidate) > maxTokens) continue;
    kept.push(word);
  }
  return kept.length > 0 ? ` ${kept.join(", ")}.` : "";
}
