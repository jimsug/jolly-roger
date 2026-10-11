import { useEffect, useMemo } from "react";

const SAMPLE_MS = 200;
// Time-domain bytes sit at 128 for silence; this is the RMS, as a fraction
// of full scale, above which a stream counts as someone talking
const SPEAKING_RMS = 0.02;

const EMPTY: ReadonlySet<string> = new Set<string>();

// The speaking set as a store rather than React state: it changes with every
// utterance, and nothing on the puzzle page renders from it, so the owner
// reads it and publishes it to the call channel from an effect instead
export type SpeakingStore = {
  get: () => ReadonlySet<string>;
  subscribe: (listener: () => void) => () => void;
};

// Which of the call's audio streams carry speech right now, sampled a few
// times a second while there are streams to sample. The store only notifies
// when the set's membership changes.
export default function useSpeakingPeers({
  audioContext,
  streams,
}: {
  audioContext: AudioContext | undefined;
  streams: Map<string, MediaStream>;
}): SpeakingStore {
  const store = useMemo(() => {
    let current = EMPTY;
    const listeners = new Set<() => void>();
    return {
      get: () => current,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      set: (next: ReadonlySet<string>) => {
        if (
          current.size === next.size &&
          [...next].every((key) => current.has(key))
        ) {
          return;
        }
        current = next;
        listeners.forEach((listener) => {
          listener();
        });
      },
    };
  }, []);

  useEffect(() => {
    if (!audioContext || streams.size === 0) {
      store.set(EMPTY);
      return undefined;
    }
    const analysers = new Map<
      string,
      { source: MediaStreamAudioSourceNode; analyser: AnalyserNode }
    >();
    streams.forEach((stream, key) => {
      if (stream.getAudioTracks().length === 0) {
        return;
      }
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      analysers.set(key, { source, analyser });
    });
    const buffer = new Uint8Array(256);
    const sample = () => {
      const next = new Set<string>();
      analysers.forEach(({ analyser }, key) => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const sampleByte of buffer) {
          const centred = (sampleByte - 128) / 128;
          sum += centred * centred;
        }
        if (Math.sqrt(sum / buffer.length) > SPEAKING_RMS) {
          next.add(key);
        }
      });
      store.set(next);
    };
    const interval = setInterval(sample, SAMPLE_MS);
    return () => {
      clearInterval(interval);
      analysers.forEach(({ source }) => source.disconnect());
      store.set(EMPTY);
    };
  }, [audioContext, streams, store]);

  return store;
}
