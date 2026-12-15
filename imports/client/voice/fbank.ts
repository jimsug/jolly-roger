// Kaldi-style log mel filterbank features, as the WeSpeaker speaker models
// expect them (and as kaldi-native-fbank computes them with its defaults
// and no dither): 25 ms frames every 10 ms, DC removed, pre-emphasis 0.97,
// Povey window, 512-point power spectrum, 80 mel bins from 20 Hz to
// Nyquist, natural log. Then each bin's mean over the clip is subtracted.

const SAMPLE_RATE = 16000;
const FRAME_LENGTH = 400;
const FRAME_SHIFT = 160;
const FFT_SIZE = 512;
const NUM_BINS = 80;
const LOW_FREQ = 20;
const PREEMPH = 0.97;
const EPSILON = 1.1920928955078125e-7;

const mel = (freq: number) => 1127 * Math.log(1 + freq / 700);

const povey = Float64Array.from(
  { length: FRAME_LENGTH },
  (_, i) =>
    (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME_LENGTH - 1))) ** 0.85,
);

// For each mel bin, the FFT bins it covers and their weights
const melBanks = (() => {
  const fftBins = FFT_SIZE / 2;
  const binWidth = SAMPLE_RATE / FFT_SIZE;
  const low = mel(LOW_FREQ);
  const high = mel(SAMPLE_RATE / 2);
  const delta = (high - low) / (NUM_BINS + 1);
  return Array.from({ length: NUM_BINS }, (_, b) => {
    const left = low + b * delta;
    const center = left + delta;
    const right = center + delta;
    const weights: [number, number][] = [];
    for (let i = 0; i < fftBins; i++) {
      const m = mel(binWidth * i);
      if (m > left && m < right) {
        weights.push([
          i,
          m <= center
            ? (m - left) / (center - left)
            : (right - m) / (right - center),
        ]);
      }
    }
    return weights;
  });
})();

// In-place radix-2 FFT of real and imaginary parts
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < size / 2; k++) {
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a]! += tr;
        im[a]! += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

// Features for 16 kHz samples in [-1, 1], frame by frame (80 values each),
// mean-normalised over the clip
export default function fbank(samples: Float32Array): Float32Array[] {
  const count =
    samples.length < FRAME_LENGTH
      ? 0
      : 1 + Math.floor((samples.length - FRAME_LENGTH) / FRAME_SHIFT);
  const frames: Float32Array[] = [];
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  for (let f = 0; f < count; f++) {
    const offset = f * FRAME_SHIFT;
    let mean = 0;
    for (let i = 0; i < FRAME_LENGTH; i++) {
      // The models expect int16-scale samples
      re[i] = samples[offset + i]! * 32768;
      mean += re[i]!;
    }
    mean /= FRAME_LENGTH;
    for (let i = 0; i < FRAME_LENGTH; i++) re[i]! -= mean;
    for (let i = FRAME_LENGTH - 1; i > 0; i--) re[i]! -= PREEMPH * re[i - 1]!;
    re[0]! -= PREEMPH * re[0]!;
    for (let i = 0; i < FRAME_LENGTH; i++) re[i]! *= povey[i]!;
    re.fill(0, FRAME_LENGTH);
    im.fill(0);
    fft(re, im);
    const out = new Float32Array(NUM_BINS);
    melBanks.forEach((weights, b) => {
      let energy = 0;
      for (const [i, w] of weights)
        energy += w * (re[i]! * re[i]! + im[i]! * im[i]!);
      out[b] = Math.log(Math.max(energy, EPSILON));
    });
    frames.push(out);
  }
  if (frames.length > 0) {
    for (let b = 0; b < NUM_BINS; b++) {
      let mean = 0;
      for (const frame of frames) mean += frame[b]!;
      mean /= frames.length;
      for (const frame of frames) frame[b]! -= mean;
    }
  }
  return frames;
}
