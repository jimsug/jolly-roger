import {
  VOICE_MODEL_ID,
  VOICE_ORT_MJS_PATH,
  VOICE_ORT_WASM_PATH,
  VOICE_TRANSFORMERS_PATH,
} from "../../lib/voiceModel";
import type {
  TranscriberRequest,
  TranscriberResponse,
} from "./transcriberProtocol";
import { joinUtterances, vocabularyPrompt } from "./transcriberProtocol";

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

async function load(baseUrl: string) {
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
  const [processor, tokenizer, model] = await Promise.all([
    transformers.AutoProcessor.from_pretrained(VOICE_MODEL_ID),
    transformers.AutoTokenizer.from_pretrained(VOICE_MODEL_ID),
    transformers.WhisperForConditionalGeneration.from_pretrained(
      VOICE_MODEL_ID,
      {
        device: "wasm",
        dtype: { encoder_model: "q8", decoder_model_merged: "q8" },
        // ONNX Runtime's memory arena holds on to about 100 MB more for no
        // speed gain here
        session_options: { enableCpuMemArena: false, enableMemPattern: false },
      },
    ),
  ]);
  loaded = { processor, tokenizer, model };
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
  const { input_features } = await processor(joinUtterances(utterances));
  const output = await model.generate({
    inputs: input_features,
    decoder_input_ids: init,
    max_new_tokens: 224,
  });
  const ids = Array.from(output.tolist()[0] ?? [], Number).slice(init.length);
  return tokenizer.decode(ids, { skip_special_tokens: true }).trim();
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  void (async () => {
    try {
      if (request.type === "load") {
        await load(request.baseUrl);
      } else {
        if (!loaded) {
          throw new Error("Not loaded");
        }
        const start = performance.now();
        const text = await transcribe(
          loaded,
          request.utterances,
          request.vocabulary,
        );
        reply({
          type: "result",
          id: request.id,
          text,
          ms: performance.now() - start,
        });
      }
    } catch (error) {
      reply({
        type: "error",
        ...(request.type === "transcribe" ? { id: request.id } : {}),
        message: error instanceof Error ? error.message : String(error),
      });
    }
  })();
});
