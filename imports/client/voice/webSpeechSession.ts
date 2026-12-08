import speechWindows from "./speechWindows";
import type { RecognitionConstructor } from "./WebSpeechListener";
import WebSpeechListener from "./WebSpeechListener";

// The most windows one report carries (reportCallSpeech's limit), and the
// least time between reports (it allows 3 calls in 6 s)
const WINDOWS_PER_REPORT = 4;
export const REPORT_INTERVAL_MS = 2500;

export type WebSpeechState = "listening" | "paused" | "failed";

// A call's transcription by the browser's own recognition, the lighter
// path for devices where whisper is too slow. The browser does the
// listening, so there's no queue to back off from: it's paused outright
// when the device needs a rest, and windows are batched into reports.
export default class WebSpeechSession {
  private listener: WebSpeechListener;

  private pending: string[] = [];

  private timer: ReturnType<typeof setTimeout> | undefined;

  private lastReport = -Infinity;

  private paused = false;

  private failed = false;

  constructor(
    track: MediaStreamTrack,
    private deps: {
      vocabulary: () => string[];
      // The dingwords alone, to favour in recognition
      phrases: () => string[];
      rewrite: (text: string) => string;
      report: (windows: string[]) => Promise<void>;
      onState: (state: WebSpeechState) => void;
      now?: () => number;
    },
    SR?: RecognitionConstructor,
  ) {
    this.listener = new WebSpeechListener(
      track,
      (text) => this.heard(text),
      () => {
        this.failed = true;
        this.deps.onState("failed");
      },
      SR,
    );
  }

  start() {
    this.listener.start(this.deps.phrases());
    this.deps.onState("listening");
  }

  // Phrases are fixed per recognition, so new words restart it
  refreshVocabulary() {
    this.listener.setVocabulary(this.deps.phrases());
  }

  setPaused(paused: boolean) {
    if (this.failed || paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      this.listener.stop();
    } else {
      this.listener.start(this.deps.phrases());
    }
    this.deps.onState(paused ? "paused" : "listening");
  }

  stop() {
    this.listener.stop();
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = [];
  }

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  private heard(text: string) {
    if (this.paused) return;
    const windows = speechWindows(
      this.deps.rewrite(text),
      this.deps.vocabulary(),
    );
    if (windows.length === 0) return;
    this.pending.push(...windows);
    this.schedule();
  }

  private schedule() {
    if (this.timer || this.pending.length === 0) return;
    const wait = Math.max(0, this.lastReport + REPORT_INTERVAL_MS - this.now());
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const batch = this.pending.splice(0, WINDOWS_PER_REPORT);
      this.lastReport = this.now();
      // A report that fails is dropped, like a whisper batch that does
      void this.deps.report(batch).catch(() => undefined);
      this.schedule();
    }, wait);
  }
}
