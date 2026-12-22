import {
  SPEAKER_MIN_SECONDS,
  SPEAKER_THRESHOLD,
  VOICE_COHORT_PATH,
  VOICE_MODEL_ID,
  VOICE_ORT_BUNDLE_PATH,
  VOICE_ORT_MJS_PATH,
  VOICE_ORT_WASM_PATH,
  VOICE_SPEAKER_MODEL_PATH,
  VOICE_TRANSFORMERS_PATH,
} from "../../lib/voiceModel";
import fbank from "./fbank";
import type { Voiceprint } from "./speakerScore";
import {
  makeVoiceprint,
  parseCohort,
  speakerScore,
  voicedWindows,
} from "./speakerScore";
import type {
  TranscriberDevice,
  TranscriberRequest,
  TranscriberResponse,
} from "./transcriberProtocol";
import {
  joinUtterances,
  maxNewTokens,
  TRANSCRIBER_SAMPLE_RATE,
  vocabularyPrompt,
} from "./transcriberProtocol";

// Meteor's rspack preset builds the client as a CommonJS library, and the
// worker entry inherits that, so the emitted chunk ends by assigning to
// module.exports. Workers have no `module`; give it one to write to.
(self as unknown as { module: unknown }).module = { exports: {} };

// The client is typed for pages, not workers: this is the worker's side
const scope = self as unknown as {
  postMessage(message: TranscriberResponse): void;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<TranscriberRequest>) => void,
  ): void;
};

// The few parts of transformers.js this uses. It's loaded at run time from
// the image bucket (imports/lib/voiceModel.ts), not bundled.
type Tensor = { tolist(): (number | bigint)[][] };
type Transformers = {
  env: {
    allowLocalModels: boolean;
    remoteHost: string;
    remotePathTemplate: string;
    backends: {
      onnx: {
        wasm: {
          numThreads: number;
          wasmPaths: { mjs: string; wasm: string };
          // Read from transformers.js's cache when it creates a session
          wasmBinary?: ArrayBuffer;
        };
      };
    };
  };
  AutoProcessor: {
    from_pretrained(
      id: string,
    ): Promise<(audio: Float32Array) => Promise<{ input_features: unknown }>>;
  };
  AutoTokenizer: {
    from_pretrained(id: string): Promise<{
      encode(text: string, options: { add_special_tokens: boolean }): number[];
      decode(ids: number[], options: { skip_special_tokens: boolean }): string;
    }>;
  };
  WhisperForConditionalGeneration: {
    from_pretrained(
      id: string,
      options: Record<string, unknown>,
    ): Promise<{
      generation_config: {
        decoder_start_token_id: number;
        prev_sot_token_id: number;
        no_timestamps_token_id: number;
      };
      generate(options: Record<string, unknown>): Promise<Tensor>;
    }>;
  };
};

type Loaded = {
  processor: Awaited<
    ReturnType<Transformers["AutoProcessor"]["from_pretrained"]>
  >;
  tokenizer: Awaited<
    ReturnType<Transformers["AutoTokenizer"]["from_pretrained"]>
  >;
  model: Awaited<
    ReturnType<
      Transformers["WhisperForConditionalGeneration"]["from_pretrained"]
    >
  >;
};

let loaded: Loaded | undefined;
// The prompt's tokens, for the vocabulary they were made from
let prompt: { key: string; ids: number[] } | undefined;

const reply = (response: TranscriberResponse) =>
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker's postMessage goes to its page and takes no origin
  scope.postMessage(response);

// The speaker model for the own-voice gate, on ONNX Runtime's own bundle
// (transformers.js doesn't export a session for other models). It loads with
// whisper when the gate is on, so the first utterance doesn't wait for it,
// or else the first time it's needed.
type Ort = {
  env: {
    wasm: {
      numThreads: number;
      wasmPaths: { mjs: string; wasm: string };
      wasmBinary?: ArrayBuffer;
    };
  };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
  InferenceSession: {
    create(
      model: Uint8Array,
      options: Record<string, unknown>,
    ): Promise<{
      run(
        feeds: Record<string, unknown>,
      ): Promise<Record<string, { data: Float32Array }>>;
    }>;
  };
};
let modelBase: string | undefined;
// ONNX Runtime's wasm as transformers.js loaded it for whisper
let whisperWasm: Transformers["env"]["backends"]["onnx"]["wasm"] | undefined;
let speaker:
  | Promise<{
      embed: (samples: Float32Array) => Promise<Float32Array>;
      cohort: Float32Array[];
    }>
  | undefined;

// A file kept in Cache Storage, as transformers.js keeps whisper's. The HTTP
// cache drops a 29 MB model whenever it needs room, and then the gate
// fetched it from the bucket again: 30 s or more on a slow link.
const SPEAKER_CACHE = "voice-speaker";
async function openCache() {
  try {
    return await caches.open(SPEAKER_CACHE);
  } catch {
    // No Cache Storage outside a secure context
    return undefined;
  }
}
async function cachedBytes(url: string): Promise<ArrayBuffer> {
  const cache = await openCache();
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) return hit.arrayBuffer();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Fetching ${url}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  // Out of quota or not allowed is fine: it's fetched again next time
  await cache?.put(url, new Response(bytes)).catch(() => undefined);
  return bytes;
}

function loadSpeaker() {
  speaker ??= (async () => {
    if (!modelBase) throw new Error("Not loaded");
    const [ort, model, cohortBytes] = await Promise.all([
      import(
        /* webpackIgnore: true */ `${modelBase}/${VOICE_ORT_BUNDLE_PATH}`
      ) as Promise<Ort>,
      cachedBytes(`${modelBase}/${VOICE_SPEAKER_MODEL_PATH}`),
      cachedBytes(`${modelBase}/${VOICE_COHORT_PATH}`),
    ]);
    ort.env.wasm.numThreads = 1;
    // The same wasm whisper runs on, already read from transformers.js's
    // cache, where it has it (else fetched again)
    ort.env.wasm.wasmPaths = whisperWasm
      ? { ...whisperWasm.wasmPaths }
      : {
          mjs: `${modelBase}/${VOICE_ORT_MJS_PATH}`,
          wasm: `${modelBase}/${VOICE_ORT_WASM_PATH}`,
        };
    if (whisperWasm?.wasmBinary) {
      ort.env.wasm.wasmBinary = whisperWasm.wasmBinary;
    }
    const session = await ort.InferenceSession.create(new Uint8Array(model), {
      executionProviders: ["wasm"],
      enableCpuMemArena: false,
      enableMemPattern: false,
    });
    const embed = async (samples: Float32Array) => {
      const frames = fbank(samples);
      const feats = new Float32Array(frames.length * frames[0]!.length);
      frames.forEach((f, i) => feats.set(f, i * f.length));
      const out = await session.run({
        feats: new ort.Tensor("float32", feats, [
          1,
          frames.length,
          frames[0]!.length,
        ]),
      });
      return out.embs!.data;
    };
    return { embed, cohort: parseCohort(cohortBytes) };
  })();
  return speaker;
}

async function enrol(recordings: Float32Array[]): Promise<Voiceprint> {
  const { embed, cohort } = await loadSpeaker();
  const windows = recordings.flatMap((r) => voicedWindows(r));
  if (windows.length < 4) {
    throw new Error("Not enough speech to recognise your voice from");
  }
  const embeddings = [];
  for (const w of windows) embeddings.push(await embed(w));
  return makeVoiceprint(embeddings, cohort);
}

// The utterances that are the voiceprint's speaker, or too short to judge
async function ownUtterances(
  utterances: Float32Array[],
  voiceprint: Voiceprint,
): Promise<Float32Array[]> {
  const { embed, cohort } = await loadSpeaker();
  const kept = [];
  for (const u of utterances) {
    if (u.length < SPEAKER_MIN_SECONDS * TRANSCRIBER_SAMPLE_RATE) {
      kept.push(u);
    } else if (
      speakerScore(voiceprint, await embed(u), cohort) >= SPEAKER_THRESHOLD
    ) {
      kept.push(u);
    }
  }
  return kept;
}

async function load(
  baseUrl: string,
  device: TranscriberDevice,
  withSpeaker: boolean,
) {
  modelBase = baseUrl;
  const start = performance.now();
  const transformers = (await import(
    /* webpackIgnore: true */ `${baseUrl}/${VOICE_TRANSFORMERS_PATH}`
  )) as Transformers;
  const { env } = transformers;
  env.allowLocalModels = false;
  env.remoteHost = `${baseUrl}/`;
  env.remotePathTemplate = "{model}/";
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = {
    mjs: `${baseUrl}/${VOICE_ORT_MJS_PATH}`,
    wasm: `${baseUrl}/${VOICE_ORT_WASM_PATH}`,
  };
  whisperWasm = env.backends.onnx.wasm;
  const [processor, tokenizer, model] = await Promise.all([
    transformers.AutoProcessor.from_pretrained(VOICE_MODEL_ID),
    transformers.AutoTokenizer.from_pretrained(VOICE_MODEL_ID),
    transformers.WhisperForConditionalGeneration.from_pretrained(
      VOICE_MODEL_ID,
      {
        device,
        // The same weights on either device, so there's one set to host
        dtype: { encoder_model: "q8", decoder_model_merged: "q8" },
        // On the CPU, ONNX Runtime's memory arena holds on to about 100 MB
        // more for no speed gain here
        ...(device === "wasm"
          ? {
              session_options: {
                enableCpuMemArena: false,
                enableMemPattern: false,
              },
            }
          : {}),
      },
    ),
  ]);
  loaded = { processor, tokenizer, model };
  // After whisper, so it can share the wasm whisper loaded
  if (withSpeaker) await loadSpeaker();
  reply({ type: "loaded", loadMs: performance.now() - start });
}

async function transcribe(
  { processor, tokenizer, model }: Loaded,
  utterances: Float32Array[],
  vocabulary: string[],
): Promise<string> {
  const key = vocabulary.join("\n");
  if (prompt?.key !== key) {
    const count = (text: string) =>
      tokenizer.encode(text, { add_special_tokens: false }).length;
    const text = vocabularyPrompt(vocabulary, count);
    prompt = {
      key,
      ids: text ? tokenizer.encode(text, { add_special_tokens: false }) : [],
    };
  }
  const gc = model.generation_config;
  const init = [
    ...(prompt.ids.length > 0 ? [gc.prev_sot_token_id, ...prompt.ids] : []),
    gc.decoder_start_token_id,
    gc.no_timestamps_token_id,
  ];
  const audio = joinUtterances(utterances);
  const { input_features } = await processor(audio);
  const output = await model.generate({
    inputs: input_features,
    decoder_input_ids: init,
    max_new_tokens: maxNewTokens(audio.length),
  });
  const ids = Array.from(output.tolist()[0] ?? [], Number).slice(init.length);
  return tokenizer.decode(ids, { skip_special_tokens: true }).trim();
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  void (async () => {
    try {
      if (request.type === "load") {
        await load(request.baseUrl, request.device, !!request.speaker);
      } else if (request.type === "enrol") {
        reply({
          type: "enrolled",
          id: request.id,
          voiceprint: await enrol(request.recordings),
        });
      } else {
        if (!loaded) {
          throw new Error("Not loaded");
        }
        const start = performance.now();
        const utterances = request.voiceprint
          ? await ownUtterances(request.utterances, request.voiceprint)
          : request.utterances;
        const text =
          utterances.length > 0
            ? await transcribe(loaded, utterances, request.vocabulary)
            : "";
        reply({
          type: "result",
          id: request.id,
          text,
          ms: performance.now() - start,
          dropped: request.utterances.length - utterances.length,
        });
      }
    } catch (error) {
      reply({
        type: "error",
        ...(request.type === "load" ? {} : { id: request.id }),
        message: error instanceof Error ? error.message : String(error),
      });
    }
  })();
});
