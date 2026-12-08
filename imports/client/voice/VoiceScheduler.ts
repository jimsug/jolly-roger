import speechWindows from "./speechWindows";
import {
  TRANSCRIBER_MAX_SECONDS,
  TRANSCRIBER_SAMPLE_RATE,
  UTTERANCE_GAP_SECONDS,
} from "./transcriberProtocol";

// Utterances older than this aren't worth transcribing any more
export const STALE_MS = 30_000;
// Busy when this many utterances are still waiting after a batch is taken
const QUEUE_BUSY = 3;
// Busy when transcribing takes this many times the device's benchmark
const SLOWDOWN_BUSY = 2;
// The pauses within one call, then off for the rest of it
export const PAUSE_MS = [60_000, 120_000, 240_000];
// How long things must stay calm before resuming after a pause
export const CALM_MS = 30_000;
// The most windows one report carries (reportCallSpeech's limit)
const WINDOWS_PER_REPORT = 4;

export type SchedulerState = "listening" | "paused" | "off";
export type PressureState = "nominal" | "fair" | "serious" | "critical";

type Timer = ReturnType<typeof setTimeout>;

export type SchedulerDeps = {
  transcribe(utterances: Float32Array[]): Promise<{ text: string; ms: number }>;
  report(windows: string[]): Promise<void>;
  // What to look for in a transcript: dingwords and their aliases
  vocabulary(): string[];
  // Applied to each transcript first (the speaker's rewrites)
  rewrite?: (transcript: string) => string;
  // The device's time to transcribe the benchmark clip, in ms
  benchmarkMs: number;
  onState(state: SchedulerState): void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => Timer;
  clearTimer?: (timer: Timer) => void;
};

const seconds = (audio: Float32Array) => audio.length / TRANSCRIBER_SAMPLE_RATE;

// Decides what gets transcribed and when, giving way whenever the device is
// busy: puzzle work matters more than dings. See "Graceful degradation" in
// docs/voice-dingwords.md.
export default class VoiceScheduler {
  private queue: { audio: Float32Array; endedAt: number }[] = [];

  private running = false;

  private recentMs: number[] = [];

  private pauses = 0;

  private state: SchedulerState = "listening";

  private stopped = false;

  private pressure: PressureState = "nominal";

  private lastBusyAt = -Infinity;

  private timer: Timer | undefined;

  private now: () => number;

  private setTimer: (fn: () => void, ms: number) => Timer;

  private clearTimer: (timer: Timer) => void;

  constructor(private deps: SchedulerDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = deps.clearTimer ?? ((timer) => clearTimeout(timer));
  }

  get current(): SchedulerState {
    return this.state;
  }

  add(audio: Float32Array, endedAt: number) {
    if (this.stopped || this.state !== "listening") return;
    this.queue.push({ audio, endedAt });
    void this.pump();
  }

  // From the Compute Pressure API, where there is one
  setPressure(pressure: PressureState) {
    this.pressure = pressure;
    if (this.pressureBusy()) {
      this.lastBusyAt = this.now();
      if (this.state === "listening" && !this.running) this.pause();
    }
  }

  // Stops for good (the call ended, or transcription was turned off),
  // without reporting it as giving up
  stop() {
    this.stopped = true;
    if (this.timer) this.clearTimer(this.timer);
    this.queue = [];
  }

  private setState(state: SchedulerState) {
    if (!this.stopped && this.state !== state) {
      this.state = state;
      this.deps.onState(state);
    }
  }

  private pressureBusy() {
    return this.pressure === "serious" || this.pressure === "critical";
  }

  private slow() {
    if (this.recentMs.length < 3) return false;
    const median = this.recentMs.toSorted((a, b) => a - b)[1]!;
    return median > SLOWDOWN_BUSY * this.deps.benchmarkMs;
  }

  private takeBatch() {
    const now = this.now();
    this.queue = this.queue.filter((u) => now - u.endedAt <= STALE_MS);
    const batch: Float32Array[] = [];
    let length = 0;
    while (this.queue.length > 0) {
      const next = seconds(this.queue[0]!.audio);
      const added = batch.length > 0 ? next + UTTERANCE_GAP_SECONDS : next;
      if (batch.length > 0 && length + added > TRANSCRIBER_MAX_SECONDS) break;
      batch.push(this.queue.shift()!.audio);
      length += added;
    }
    return batch;
  }

  private async pump() {
    if (this.stopped || this.running || this.state !== "listening") return;
    const batch = this.takeBatch();
    if (batch.length === 0) return;

    this.running = true;
    try {
      const { text, ms } = await this.deps.transcribe(batch);
      this.recentMs = [...this.recentMs, ms].slice(-3);
      const windows = speechWindows(
        this.deps.rewrite ? this.deps.rewrite(text) : text,
        this.deps.vocabulary(),
      );
      for (let i = 0; i < windows.length; i += WINDOWS_PER_REPORT) {
        await this.deps.report(windows.slice(i, i + WINDOWS_PER_REPORT));
      }
    } catch {
      // A batch that couldn't be transcribed or reported is dropped, like a
      // stale one; dings are best effort
    } finally {
      this.running = false;
    }

    if (this.stopped || this.state !== "listening") return;
    if (this.pressureBusy() || this.slow() || this.queue.length > QUEUE_BUSY) {
      this.lastBusyAt = this.now();
      this.pause();
    } else {
      void this.pump();
    }
  }

  // Pauses for longer each time within a call, then gives up on the call
  private pause() {
    this.queue = [];
    const duration = PAUSE_MS[this.pauses];
    this.pauses += 1;
    if (duration === undefined) {
      // Off for the rest of the call
      this.setState("off");
      this.stop();
      return;
    }
    this.setState("paused");
    this.timer = this.setTimer(() => this.tryResume(), duration);
  }

  // Resumes once the device has been calm for a while
  private tryResume() {
    if (this.stopped) return;
    const calmFor = this.now() - this.lastBusyAt;
    if (this.pressureBusy() || calmFor < CALM_MS) {
      this.timer = this.setTimer(
        () => this.tryResume(),
        Math.max(1000, CALM_MS - calmFor),
      );
      return;
    }
    this.recentMs = [];
    this.setState("listening");
  }

  // How many times this call it has had to pause
  get pauseCount() {
    return this.pauses;
  }
}
