import {
  VOICE_BENCHMARK_EXPECTED,
  VOICE_BENCHMARK_PATH,
  VOICE_BENCHMARK_SECONDS,
  VOICE_MODEL_PREFIX,
} from "../../lib/voiceModel";
import Transcriber from "./Transcriber";
import type { TranscriberDevice } from "./transcriberProtocol";
import { TRANSCRIBER_SAMPLE_RATE } from "./transcriberProtocol";

// Whether this device can transcribe for voice dingwords, in two steps: a
// silent pre-screen (no permissions, no mic, no downloads) that decides
// whether to offer it at all, and a benchmark the user starts, which
// downloads the model and times it on a known clip.

export type PreScreen = { pass: boolean; reason: string };

export type PreScreenInputs = {
  hasWebGpuAdapter: boolean;
  cores: number | undefined;
  // navigator.deviceMemory, which Chrome caps at 8; undefined elsewhere
  memoryGb: number | undefined;
};

// Memory decides it as much as cores: the transcriber takes about 450 MB,
// and a tab killed for memory drops its user out of the call. 8 GB is the
// most Chrome will say. Where the browser doesn't say (Firefox, Safari),
// cores stand in, and the benchmark has the final word.
export function judgePreScreen({
  hasWebGpuAdapter,
  cores,
  memoryGb,
}: PreScreenInputs): PreScreen {
  if (memoryGb !== undefined && memoryGb < 8) {
    return { pass: false, reason: `reports ${memoryGb} GB of memory` };
  }
  if (hasWebGpuAdapter) {
    return { pass: true, reason: "has a GPU the browser can use" };
  }
  if ((cores ?? 0) >= 8) {
    return { pass: true, reason: `has ${cores} cores` };
  }
  return {
    pass: false,
    reason: `has ${cores ?? "an unknown number of"} cores and no usable GPU`,
  };
}

export async function preScreen(): Promise<PreScreen> {
  const nav = navigator as Navigator & {
    gpu?: { requestAdapter(): Promise<unknown> };
    deviceMemory?: number;
  };
  let hasWebGpuAdapter = false;
  try {
    hasWebGpuAdapter = !!(await nav.gpu?.requestAdapter());
  } catch {
    // No WebGPU, or it's turned off
  }
  return judgePreScreen({
    hasWebGpuAdapter,
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
  });
}

export type Benchmark = {
  pass: boolean;
  // ms to transcribe the clip once warmed up, and that over its length
  ms: number;
  rtf: number;
  heard: string;
  // Where whisper ran: the faster of the CPU and the GPU, where there is one
  device?: TranscriberDevice;
};

// Real-time factor a device must beat (time to transcribe / length of audio)
export const BENCHMARK_MAX_RTF = 0.3;

async function benchmarkOn(
  baseUrl: string,
  clip: Float32Array,
  device: TranscriberDevice,
): Promise<Benchmark> {
  const transcriber = new Transcriber();
  try {
    await transcriber.load(baseUrl, device);
    await transcriber.transcribe([clip.slice()], []);
    const { text, ms } = await transcriber.transcribe([clip.slice()], []);
    const rtf = ms / 1000 / VOICE_BENCHMARK_SECONDS;
    return {
      pass: rtf < BENCHMARK_MAX_RTF && VOICE_BENCHMARK_EXPECTED.test(text),
      ms,
      rtf,
      heard: text,
      device,
    };
  } finally {
    transcriber.terminate();
  }
}

// Loads the model from baseUrl and times it on the benchmark clip (the
// second run, since the first warms things up), on the CPU and, where the
// browser has one, the GPU, keeping whichever passes faster. The caller
// says when; it downloads the model the first time.
export async function benchmark(baseUrl: string): Promise<Benchmark> {
  const clip = await loadClip(`${baseUrl}/${VOICE_BENCHMARK_PATH}`);
  const results = [await benchmarkOn(baseUrl, clip, "wasm")];
  if (await hasWebGpu()) {
    try {
      results.push(await benchmarkOn(baseUrl, clip, "webgpu"));
    } catch {
      // A GPU the browser offers but can't run this on: the CPU it is
    }
  }
  return pickBenchmark(results);
}

// The fastest result that passed, or else the first (the CPU's), to say why
export function pickBenchmark(results: Benchmark[]): Benchmark {
  const passing = results.filter((r) => r.pass).toSorted((a, b) => a.ms - b.ms);
  return passing[0] ?? results[0]!;
}

async function hasWebGpu(): Promise<boolean> {
  try {
    const gpu = (
      navigator as Navigator & {
        gpu?: { requestAdapter(): Promise<unknown> };
      }
    ).gpu;
    return !!(await gpu?.requestAdapter());
  } catch {
    return false;
  }
}

// Where this device should run whisper, by its benchmark
export function transcriberDevice(): TranscriberDevice {
  return storedCapability()?.benchmark?.device ?? "wasm";
}

// Decodes the clip to 16 kHz mono
async function loadClip(url: string): Promise<Float32Array> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Fetching the benchmark clip: ${response.status}`);
  const encoded = await response.arrayBuffer();
  const decoder = new OfflineAudioContext(1, 1, TRANSCRIBER_SAMPLE_RATE);
  const decoded = await decoder.decodeAudioData(encoded);
  const render = new OfflineAudioContext(
    1,
    Math.ceil(decoded.duration * TRANSCRIBER_SAMPLE_RATE),
    TRANSCRIBER_SAMPLE_RATE,
  );
  const source = render.createBufferSource();
  source.buffer = decoded;
  source.connect(render.destination);
  source.start();
  return (await render.startRendering()).getChannelData(0);
}

// What this device found, kept in localStorage. It's redone when the browser
// or the model changes, and a device that keeps struggling in calls is
// marked failed until the benchmark is run again.
export type StoredCapability = {
  userAgent: string;
  model: string;
  // Unset until it has run on this device
  preScreen?: PreScreen;
  benchmark?: Benchmark;
  // Set when the device crashed the transcriber, or gave up on two calls in
  // a row
  failed?: boolean;
  // Consecutive calls that ended with transcription off for being busy
  busyCalls?: number;
};

const STORAGE_KEY = "voiceDingwords.capability";

export function storedCapability(): StoredCapability | undefined {
  try {
    const stored = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null",
    ) as StoredCapability | null;
    if (
      stored?.userAgent !== navigator.userAgent ||
      stored.model !== VOICE_MODEL_PREFIX
    ) {
      return undefined;
    }
    return stored;
  } catch {
    return undefined;
  }
}

export function storeCapability(
  update: Partial<Omit<StoredCapability, "userAgent" | "model">>,
) {
  const current = storedCapability();
  const next: StoredCapability = {
    ...current,
    ...update,
    userAgent: navigator.userAgent,
    model: VOICE_MODEL_PREFIX,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private windows and the like: the device just gets checked again
  }
}

// Whether this device may transcribe: it passed the benchmark and hasn't
// been marked failed since
export function deviceCanTranscribe(): boolean {
  const stored = storedCapability();
  return !!stored?.benchmark?.pass && !stored.failed;
}
