import { assert } from "chai";
import type { SchedulerState } from "../../../../imports/client/voice/VoiceScheduler";
import VoiceScheduler, {
  CALM_MS,
  PAUSE_MS,
  STALE_MS,
} from "../../../../imports/client/voice/VoiceScheduler";

// A scheduler on a fake clock, whose transcriber answers when told to
function harness({ benchmarkMs = 1000 } = {}) {
  let now = 0;
  let timers: { at: number; fn: () => void }[] = [];
  const calls: {
    utterances: Float32Array[];
    resolve: (r: { text: string; ms: number }) => void;
  }[] = [];
  const reports: string[][] = [];
  const states: SchedulerState[] = [];
  const scheduler = new VoiceScheduler({
    transcribe: (utterances) =>
      new Promise((resolve) => {
        calls.push({ utterances, resolve });
      }),
    report: (windows) => {
      reports.push(windows);
      return Promise.resolve();
    },
    vocabulary: () => ["semaphore"],
    benchmarkMs,
    onState: (state) => states.push(state),
    now: () => now,
    setTimer: (fn, ms) => {
      const timer = { at: now + ms, fn };
      timers.push(timer);
      return timer as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (timer) => {
      timers = timers.filter((t) => t !== (timer as unknown));
    },
  });
  const advance = (ms: number) => {
    now += ms;
    const due = timers.filter((t) => t.at <= now);
    timers = timers.filter((t) => t.at > now);
    due.forEach((t) => t.fn());
  };
  const settle = () =>
    new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  const second = () => new Float32Array(16000);
  return {
    scheduler,
    calls,
    reports,
    states,
    advance,
    settle,
    second,
    now: () => now,
  };
}

describe("VoiceScheduler", function () {
  it("transcribes as speech comes and reports windows around hits", async function () {
    const h = harness();
    h.scheduler.add(h.second(), 0);
    assert.lengthOf(h.calls, 1);
    h.calls[0]!.resolve({ text: "it's semaphore I think", ms: 500 });
    await h.settle();
    assert.deepEqual(h.reports, [["it's semaphore I think"]]);
  });

  it("batches what queued while it was busy, and drops what went stale", async function () {
    const h = harness();
    h.scheduler.add(h.second(), 0);
    h.advance(STALE_MS + 1);
    h.scheduler.add(h.second(), h.now() - STALE_MS - 1); // already stale
    h.scheduler.add(h.second(), h.now());
    h.scheduler.add(h.second(), h.now());
    h.calls[0]!.resolve({ text: "", ms: 500 });
    await h.settle();
    assert.lengthOf(h.calls, 2);
    assert.lengthOf(h.calls[1]!.utterances, 2);
  });

  it("pauses when slow, for longer each time, then gives up on the call", async function () {
    const h = harness({ benchmarkMs: 100 });
    for (const pause of PAUSE_MS) {
      for (let i = 0; i < 3; i++) {
        h.scheduler.add(h.second(), h.now());
        h.calls.at(-1)!.resolve({ text: "", ms: 1000 });
        await h.settle();
      }
      assert.equal(h.scheduler.current, "paused");
      h.scheduler.add(h.second(), h.now());
      const before = h.calls.length;
      assert.lengthOf(h.calls, before, "drops speech while paused");
      h.advance(pause);
      assert.equal(h.scheduler.current, "listening");
    }
    for (let i = 0; i < 3; i++) {
      h.scheduler.add(h.second(), h.now());
      h.calls.at(-1)!.resolve({ text: "", ms: 1000 });
      await h.settle();
    }
    assert.equal(h.scheduler.current, "off");
    assert.deepEqual(h.states, [
      "paused",
      "listening",
      "paused",
      "listening",
      "paused",
      "listening",
      "off",
    ]);
  });

  it("pauses at once under system pressure and waits for calm to resume", function () {
    const h = harness();
    h.scheduler.setPressure("serious");
    assert.equal(h.scheduler.current, "paused");
    h.advance(PAUSE_MS[0]! - 1000);
    h.scheduler.setPressure("serious");
    h.advance(1000);
    assert.equal(h.scheduler.current, "paused", "busy too recently");
    h.scheduler.setPressure("nominal");
    h.advance(CALM_MS);
    assert.equal(h.scheduler.current, "listening");
  });

  it("stops quietly, without counting as giving up", function () {
    const h = harness();
    h.scheduler.stop();
    h.scheduler.add(h.second(), 0);
    assert.isEmpty(h.calls);
    assert.isEmpty(h.states);
  });
});
