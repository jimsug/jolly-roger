// Messages between the page and the transcriber worker

import type { Voiceprint } from "./speakerScore";

// Where whisper runs: the CPU (WebAssembly, the floor everything is sized
// for) or the GPU, where the device check found it faster
export type TranscriberDevice = "wasm" | "webgpu";

export type TranscriberRequest =
  | {
      type: "load";
      baseUrl: string;
      device: TranscriberDevice;
      // Load the own-voice gate's speaker model too, so the first gated
      // utterance doesn't wait for it
      speaker?: boolean;
    }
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
// about 224 prompt tokens, so on a long list some words can't be prompted
// (they're still matched). The more tokens whisper spells a word with, the
// rarer it is to whisper and the more the prompt helps: in the spike,
// unprompted tiny.en got 10 of 14 one-token dingwords but 2 of 14 of three
// tokens or more, and the prompt lifted those to 10. So words go in bands
// (three tokens or more, then two, then one), each band in the
// publication's order, which takes turns between receivers, and whatever
// doesn't fit is left out.
export function vocabularyPrompt(
  vocabulary: string[],
  tokenCount: (text: string) => number,
  maxTokens = 200,
): string {
  const band = (w: string) => Math.min(3, tokenCount(` ${w}`));
  const ordered = [...new Set(vocabulary)]
    .map((word) => ({ word, band: band(word) }))
    .toSorted((a, b) => b.band - a.band)
    .map(({ word }) => word);
  const kept: string[] = [];
  for (const word of ordered) {
    const candidate = ` ${[...kept, word].join(", ")}.`;
    if (tokenCount(candidate) > maxTokens) continue;
    kept.push(word);
  }
  return kept.length > 0 ? ` ${kept.join(", ")}.` : "";
}

// The most tokens worth decoding for this much audio. Fast speech is about
// 4 tokens a second; the cap stops a transcriber stuck repeating itself on
// noise from running on to whisper's own limit.
export const MAX_DECODE_TOKENS = 224;
export function maxNewTokens(samples: number): number {
  const seconds = samples / TRANSCRIBER_SAMPLE_RATE;
  return Math.min(MAX_DECODE_TOKENS, Math.ceil(seconds * 6) + 10);
}
