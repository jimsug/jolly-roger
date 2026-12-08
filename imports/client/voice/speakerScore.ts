import {
  SPEAKER_COHORT_TOP_K,
  SPEAKER_EMBEDDING_SIZE,
} from "../../lib/voiceModel";
import { TRANSCRIBER_SAMPLE_RATE } from "./transcriberProtocol";

// The arithmetic of the own-voice gate (docs/voice-dingwords.md): speaker
// embeddings compared by cosine, normalised against a cohort of other
// voices (adaptive symmetric normalisation), so one threshold suits every
// speaker.

export type Voiceprint = {
  // The speaker's unit-length mean embedding
  embedding: number[];
  // Its scores against the closest of the cohort
  mean: number;
  std: number;
};

export function unit(v: ArrayLike<number>): Float32Array {
  let norm = 0;
  for (const x of Array.from(v)) norm += x * x;
  norm = Math.sqrt(norm) || 1;
  return Float32Array.from(v, (x) => x / norm);
}

export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

// The cohort file: unit-length embeddings back to back
export function parseCohort(buffer: ArrayBuffer): Float32Array[] {
  const all = new Float32Array(buffer);
  const out: Float32Array[] = [];
  for (
    let i = 0;
    i + SPEAKER_EMBEDDING_SIZE <= all.length;
    i += SPEAKER_EMBEDDING_SIZE
  ) {
    out.push(all.subarray(i, i + SPEAKER_EMBEDDING_SIZE));
  }
  return out;
}

// How an embedding scores against the cohort voices closest to it
export function cohortStats(
  embedding: ArrayLike<number>,
  cohort: Float32Array[],
  topK = SPEAKER_COHORT_TOP_K,
): { mean: number; std: number } {
  const scores = cohort
    .map((c) => dot(c, embedding))
    .toSorted((a, b) => b - a)
    .slice(0, topK);
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance =
    scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length;
  return { mean, std: Math.sqrt(variance) || 1 };
}

export function makeVoiceprint(
  embeddings: ArrayLike<number>[],
  cohort: Float32Array[],
): Voiceprint {
  const sum = new Float32Array(embeddings[0]?.length ?? SPEAKER_EMBEDDING_SIZE);
  for (const e of embeddings) {
    const u = unit(e);
    for (let i = 0; i < sum.length; i++) sum[i]! += u[i]!;
  }
  const embedding = unit(sum);
  return {
    embedding: Array.from(embedding),
    ...cohortStats(embedding, cohort),
  };
}

// The normalised score of an utterance's embedding against a voiceprint
export function speakerScore(
  voiceprint: Voiceprint,
  embedding: ArrayLike<number>,
  cohort: Float32Array[],
): number {
  const test = unit(embedding);
  const raw = dot(voiceprint.embedding, test);
  const t = cohortStats(test, cohort);
  return (
    0.5 * ((raw - voiceprint.mean) / voiceprint.std + (raw - t.mean) / t.std)
  );
}

// 1.5 s windows (half overlapping) that are mostly speech, for enrolment:
// at least 60% of their 20 ms frames above a level set from the clip's
// own loud frames
export function voicedWindows(
  samples: Float32Array,
  seconds = 1.5,
): Float32Array[] {
  const rate = TRANSCRIBER_SAMPLE_RATE;
  const n = Math.round(seconds * rate);
  const hop = Math.round(n / 2);
  const frame = rate / 50;
  const levels: number[] = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let sum = 0;
    for (let j = i; j < i + frame; j++) sum += samples[j]! * samples[j]!;
    levels.push(Math.sqrt(sum / frame));
  }
  const sorted = levels.toSorted((a, b) => a - b);
  const floor = Math.max(
    0.005,
    (sorted[Math.floor(sorted.length * 0.9)] ?? 0) * 0.15,
  );
  const out: Float32Array[] = [];
  for (let i = 0; i + n <= samples.length; i += hop) {
    const window = levels.slice(i / frame, (i + n) / frame);
    const loud = window.filter((l) => l > floor).length;
    if (window.length > 0 && loud / window.length >= 0.6) {
      out.push(samples.subarray(i, i + n));
    }
  }
  return out;
}
