// The files a browser needs to transcribe speech for voice dingwords
// (docs/voice-dingwords.md): transformers.js's self-contained browser build,
// the ONNX Runtime WebAssembly it runs on, and whisper tiny.en with 8-bit
// weights. An admin installs them into the image bucket from these pinned
// sources (installVoiceModel), each checked against its hash, and browsers
// load them from there.

const TRANSFORMERS_VERSION = "4.3.2";
const ORT_VERSION = "1.31.0-dev.20260914-8d85527a0";
const MODEL = "onnx-community/whisper-tiny.en";
const MODEL_REVISION = "794207fec2761281fe63a23a94b7e9f53a4efbc1";

// Where the files go in the bucket. Change it whenever any file does, so a
// browser never mixes an old cached file with a new one.
export const VOICE_MODEL_PREFIX = "voice/whisper-tiny.en-q8-v2";

// The model's id as transformers.js is given it: a path under the prefix
export const VOICE_MODEL_ID = "whisper-tiny.en";
export const VOICE_TRANSFORMERS_PATH = "transformers.min.js";
export const VOICE_ORT_MJS_PATH = "ort/ort-wasm-simd-threaded.asyncify.mjs";
export const VOICE_ORT_WASM_PATH = "ort/ort-wasm-simd-threaded.asyncify.wasm";
// A public domain clip a device is benchmarked on before it may transcribe:
// about 11 s of President Kennedy's inaugural address, which should come
// out with this in it
export const VOICE_BENCHMARK_PATH = "benchmark/jfk.wav";
export const VOICE_BENCHMARK_SECONDS = 11;
export const VOICE_BENCHMARK_EXPECTED = /ask not what your country/i;

// The own-voice gate (docs/voice-dingwords.md): ONNX Runtime's own browser
// bundle (the same version and wasm transformers.js uses, which doesn't
// export a session for other models), WeSpeaker's CAM++ speaker model, and
// the cohort of other voices its scores are normalised against
export const VOICE_ORT_BUNDLE_PATH = "ort/ort.webgpu.bundle.min.mjs";
export const VOICE_SPEAKER_MODEL_PATH = "speaker/campplus-voxceleb.onnx";
export const VOICE_COHORT_PATH = "speaker/cohort-campp-v1.f32";
export const SPEAKER_EMBEDDING_SIZE = 512;
// Scores are AS-normalised against the cohort's closest TOP_K; above this,
// an utterance counts as the enrolled speaker. Measured at about a 0.3%
// equal error rate, set a little lenient so the speaker's own words rarely
// go (voice-dingwords-spike/notes.md)
export const SPEAKER_COHORT_TOP_K = 100;
export const SPEAKER_THRESHOLD = 3;
// Shorter utterances can't be judged reliably, so they're let through
export const SPEAKER_MIN_SECONDS = 1.5;

export type VoiceModelFile = {
  // Under VOICE_MODEL_PREFIX
  path: string;
  // A URL, or private:<path> for a file in the app's private/ directory
  source: string;
  sha256: string;
  bytes: number;
  contentType: string;
  // Stored gzipped (and served with Content-Encoding: gzip), for files that
  // shrink a lot
  gzip?: boolean;
  // Only for the own-voice gate, so only loaded for a voice sample
  speaker?: boolean;
};

const modelFile = (
  file: string,
  sha256: string,
  bytes: number,
  contentType = "application/json",
): VoiceModelFile => ({
  path: `${VOICE_MODEL_ID}/${file}`,
  source: `https://huggingface.co/${MODEL}/resolve/${MODEL_REVISION}/${file}`,
  sha256,
  bytes,
  contentType,
});

export const VOICE_MODEL_FILES: VoiceModelFile[] = [
  {
    path: VOICE_BENCHMARK_PATH,
    source:
      "https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/542437c29cc5273cfd29e25c77696f2b349badd7/jfk.wav",
    sha256: "aa81c2552465568567e670f3823117e633900d16bd6202346a72f3c8464c74c8",
    bytes: 1940478,
    contentType: "audio/wav",
  },
  {
    path: VOICE_TRANSFORMERS_PATH,
    source: `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${TRANSFORMERS_VERSION}/dist/transformers.min.js`,
    sha256: "8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb",
    bytes: 587917,
    contentType: "text/javascript",
    gzip: true,
  },
  {
    path: VOICE_ORT_MJS_PATH,
    source: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort-wasm-simd-threaded.asyncify.mjs`,
    sha256: "0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611",
    bytes: 53057,
    contentType: "text/javascript",
    gzip: true,
  },
  {
    path: VOICE_ORT_WASM_PATH,
    source: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort-wasm-simd-threaded.asyncify.wasm`,
    sha256: "49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082",
    bytes: 26861777,
    contentType: "application/wasm",
    gzip: true,
  },
  {
    path: VOICE_ORT_BUNDLE_PATH,
    source: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort.webgpu.bundle.min.mjs`,
    sha256: "7c93a51e9906b246af505bbfbfa4e5806ebe70a081ab0ca0d34e1180293f4f8d",
    bytes: 117929,
    contentType: "text/javascript",
    gzip: true,
    speaker: true,
  },
  {
    path: VOICE_SPEAKER_MODEL_PATH,
    source:
      "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/wespeaker_en_voxceleb_CAM++.onnx",
    sha256: "00eddc01af58afef93d870df1138e41711619b4b7c1c505b48106ee003daa833",
    bytes: 29281675,
    contentType: "application/octet-stream",
    speaker: true,
  },
  {
    path: VOICE_COHORT_PATH,
    source: "private:voice/cohort-campp-v1.f32",
    sha256: "90747740b02508f17388762caa8efcbd512f04bc82913c999921d0aab072e2ab",
    bytes: 378880,
    contentType: "application/octet-stream",
    speaker: true,
  },
  modelFile(
    "config.json",
    "251ea843b5901a99efa58c0b99b8052c6019aa3e7d2baf46693a1128ff606233",
    2197,
  ),
  modelFile(
    "generation_config.json",
    "7b2e8451ed5f118e75fdd991409d72119d21d2fef1eba9723f68fb9c57fe5dc9",
    1646,
  ),
  modelFile(
    "preprocessor_config.json",
    "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d",
    339,
  ),
  modelFile(
    "tokenizer.json",
    "5eb60cec1e77aeeb6869a2bb5a8e01a84c3fe5d072d75369343021fe6f5310d0",
    2405679,
  ),
  modelFile(
    "tokenizer_config.json",
    "93879c3dccdd4b976f709acd85b44778873f30c275e67026f30ca1e4c975230c",
    282662,
  ),
  modelFile(
    "onnx/encoder_model_quantized.onnx",
    "e93ec822f16a8fd264e7de972ad17d615ea7334b75a52d54c50c2e18dd503a25",
    10124993,
    "application/octet-stream",
  ),
  modelFile(
    "onnx/decoder_model_merged_quantized.onnx",
    "c0592d0749413c960569e1c7fb806b060d5d18f3ebad4a95cbf9a77dc6e9be52",
    30718858,
    "application/octet-stream",
  ),
];

// Roughly what a browser downloads the first time (the gzipped files come to
// about a quarter of their size): for the device check and transcribing,
// and on top of that for a voice sample, which also needs the speaker model
const downloadBytes = (files: VoiceModelFile[]) =>
  files.reduce(
    (total, file) => total + (file.gzip ? file.bytes / 4 : file.bytes),
    0,
  );
export const VOICE_TRANSCRIBER_DOWNLOAD_BYTES = downloadBytes(
  VOICE_MODEL_FILES.filter((file) => !file.speaker),
);
export const VOICE_SPEAKER_DOWNLOAD_BYTES = downloadBytes(
  VOICE_MODEL_FILES.filter((file) => file.speaker),
);
