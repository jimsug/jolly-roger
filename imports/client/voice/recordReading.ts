import getAudioStream, {
  PREFERRED_AUDIO_DEVICE_STORAGE_KEY,
} from "../getAudioStream";
import startMicCapture from "./micCapture";
import { resample } from "./UtteranceChunker";

export type ReadingRecorder = {
  // Ends the sentence being read and starts the next
  next(): void;
  // Ends the last sentence and hands back each one, at 16 kHz
  finish(): Float32Array[];
  // Stops without keeping anything
  cancel(): void;
};

// Records a reading one sentence at a time, split where the reader presses
// Next, from the same microphone calls use. The audio stays in memory and is
// thrown away once transcribed.
export default async function recordReading(): Promise<ReadingRecorder> {
  let preferred: string | undefined;
  try {
    preferred =
      localStorage.getItem(PREFERRED_AUDIO_DEVICE_STORAGE_KEY) ?? undefined;
  } catch {
    preferred = undefined;
  }
  const stream = await getAudioStream(preferred);
  const audioContext = new AudioContext();
  const segments: Float32Array[][] = [[]];
  const stopCapture = await startMicCapture(
    { audioContext, localStream: stream },
    (samples) => segments.at(-1)!.push(samples),
  );
  const close = () => {
    stopCapture();
    stream.getTracks().forEach((track) => track.stop());
    void audioContext.close();
  };
  return {
    next() {
      segments.push([]);
    },
    finish() {
      close();
      return segments.map((blocks) => {
        const joined = new Float32Array(
          blocks.reduce((n, b) => n + b.length, 0),
        );
        let offset = 0;
        blocks.forEach((b) => {
          joined.set(b, offset);
          offset += b.length;
        });
        return resample(joined, audioContext.sampleRate);
      });
    },
    cancel() {
      close();
    },
  };
}
