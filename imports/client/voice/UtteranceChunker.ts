import { TRANSCRIBER_SAMPLE_RATE } from "./transcriberProtocol";

// Level above which a 20 ms frame counts as speech, as in useSpeakingPeers
// (the capture has auto gain on)
export const SPEECH_RMS = 0.02;
const FRAME_SECONDS = 0.02;
// An utterance ends after this much quiet, or at this length
const END_SILENCE_SECONDS = 0.6;
const MAX_UTTERANCE_SECONDS = 15;
// Less speech than this is a cough, a click or a "yeah", not worth a
// transcriber pass. A dingword said on its own ("kakuro?") is about half a
// second, so not much higher.
export const MIN_SPEECH_SECONDS = 0.5;
// Kept from before speech starts, so the first syllable isn't clipped
const PRE_ROLL_SECONDS = 0.2;

// Cuts a stream of mic samples into utterances by level, and hands each one
// over resampled to 16 kHz mono with the time it ended. Cheap enough to run
// on the main thread: a sum of squares per frame, and a resample per
// utterance.
export default class UtteranceChunker {
  private frameSize: number;

  private frame: Float32Array;

  private frameFill = 0;

  private preRoll: Float32Array[] = [];

  private current: Float32Array[] | undefined;

  private speechFrames = 0;

  private quietFrames = 0;

  constructor(
    private sampleRate: number,
    private onUtterance: (audio: Float32Array, endedAt: number) => void,
    private now: () => number = () => Date.now(),
  ) {
    this.frameSize = Math.round(sampleRate * FRAME_SECONDS);
    this.frame = new Float32Array(this.frameSize);
  }

  // Takes any number of samples at the capture's sample rate
  push(samples: Float32Array) {
    let offset = 0;
    while (offset < samples.length) {
      const n = Math.min(
        samples.length - offset,
        this.frameSize - this.frameFill,
      );
      this.frame.set(samples.subarray(offset, offset + n), this.frameFill);
      this.frameFill += n;
      offset += n;
      if (this.frameFill === this.frameSize) {
        this.onFrame(this.frame.slice());
        this.frameFill = 0;
      }
    }
  }

  private onFrame(frame: Float32Array) {
    let sum = 0;
    for (const x of frame) sum += x * x;
    const loud = Math.sqrt(sum / frame.length) > SPEECH_RMS;

    if (!this.current) {
      if (loud) {
        this.current = [...this.preRoll, frame];
        this.preRoll = [];
        this.speechFrames = 1;
        this.quietFrames = 0;
      } else {
        this.preRoll.push(frame);
        const keep = Math.round(PRE_ROLL_SECONDS / FRAME_SECONDS);
        if (this.preRoll.length > keep) this.preRoll.shift();
      }
      return;
    }

    this.current.push(frame);
    if (loud) {
      this.speechFrames += 1;
      this.quietFrames = 0;
    } else {
      this.quietFrames += 1;
    }
    const frames = this.current.length;
    if (
      this.quietFrames * FRAME_SECONDS >= END_SILENCE_SECONDS ||
      frames * FRAME_SECONDS >= MAX_UTTERANCE_SECONDS
    ) {
      this.finish();
    }
  }

  // Ends the utterance in progress, if any (say, on mute)
  finish() {
    const frames = this.current;
    this.current = undefined;
    if (!frames || this.speechFrames * FRAME_SECONDS < MIN_SPEECH_SECONDS) {
      return;
    }
    const joined = new Float32Array(frames.length * this.frameSize);
    frames.forEach((f, i) => joined.set(f, i * this.frameSize));
    this.onUtterance(resample(joined, this.sampleRate), this.now());
  }
}

// Down to 16 kHz by averaging each output sample's span of input samples:
// crude, but whisper copes, and it's cheap
export function resample(input: Float32Array, rate: number): Float32Array {
  if (rate === TRANSCRIBER_SAMPLE_RATE) return input;
  const ratio = rate / TRANSCRIBER_SAMPLE_RATE;
  const output = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i++) {
    const from = Math.floor(i * ratio);
    const to = Math.max(from + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = from; j < to; j++) sum += input[j]!;
    output[i] = sum / (to - from);
  }
  return output;
}
