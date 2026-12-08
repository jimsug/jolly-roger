import type { MicTap } from "../audio/micTap";

// An AudioWorklet that only copies the mic's samples out to the page about
// ten times a second. It's loaded from a Blob rather than bundled, since it
// is this small and the bundler would wrap it as a CommonJS module. It runs
// on the call's audio thread, so it does nothing else.
const PROCESSOR = "jr-voice-capture";
const WORKLET_SOURCE = `
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.blocks = [];
    this.length = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      this.blocks.push(channel.slice());
      this.length += channel.length;
      if (this.length >= sampleRate / 10) {
        const out = new Float32Array(this.length);
        let offset = 0;
        for (const block of this.blocks) {
          out.set(block, offset);
          offset += block.length;
        }
        this.port.postMessage(out, [out.buffer]);
        this.blocks = [];
        this.length = 0;
      }
    }
    return true;
  }
}
registerProcessor("${PROCESSOR}", Capture);
`;

const loaded = new WeakMap<AudioContext, Promise<void>>();

function loadWorklet(context: AudioContext) {
  let loading = loaded.get(context);
  if (!loading) {
    const url = URL.createObjectURL(
      new Blob([WORKLET_SOURCE], { type: "text/javascript" }),
    );
    loading = context.audioWorklet
      .addModule(url)
      .finally(() => URL.revokeObjectURL(url));
    loaded.set(context, loading);
  }
  return loading;
}

// Starts handing the local mic's samples (at the context's sample rate) to
// onSamples; returns a function that stops it
export default async function startMicCapture(
  { audioContext, localStream }: MicTap,
  onSamples: (samples: Float32Array) => void,
): Promise<() => void> {
  await loadWorklet(audioContext);
  const source = audioContext.createMediaStreamSource(localStream);
  const node = new AudioWorkletNode(audioContext, PROCESSOR, {
    numberOfInputs: 1,
    numberOfOutputs: 0,
    channelCount: 1,
    channelCountMode: "explicit",
  });
  node.port.addEventListener("message", (event: MessageEvent<Float32Array>) =>
    onSamples(event.data),
  );
  node.port.start();
  source.connect(node);
  return () => {
    source.disconnect();
    node.port.close();
  };
}
