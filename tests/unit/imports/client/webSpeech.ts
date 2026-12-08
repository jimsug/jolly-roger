import { assert } from "chai";
import sinon from "sinon";
import WebSpeechListener from "../../../../imports/client/voice/WebSpeechListener";
import WebSpeechSession, {
  REPORT_INTERVAL_MS,
} from "../../../../imports/client/voice/webSpeechSession";

// A stand-in for SpeechRecognition that the test drives by hand
class FakeRecognition extends EventTarget {
  static made: FakeRecognition[] = [];

  lang = "";

  continuous = false;

  interimResults = true;

  processLocally = false;

  phrases: unknown[] = [];

  started = false;

  ended = false;

  constructor() {
    super();
    FakeRecognition.made.push(this);
  }

  start() {
    this.started = true;
  }

  stop() {
    this.end();
  }

  abort() {
    this.fire("error", { error: "aborted" });
    this.end();
  }

  end() {
    if (this.ended) return;
    this.ended = true;
    this.fire("end", {});
  }

  say(transcript: string, isFinal = true) {
    const result = Object.assign([{ transcript }], { isFinal });
    this.fire("result", { resultIndex: 0, results: [result] });
  }

  private fire(type: string, fields: object) {
    this.dispatchEvent(Object.assign(new Event(type), fields));
  }
}

const SR = FakeRecognition as unknown as ConstructorParameters<
  typeof WebSpeechListener
>[3];
const latest = () => FakeRecognition.made.at(-1)!;
const track = {} as MediaStreamTrack;
const ignore = sinon.stub();

describe("WebSpeechListener", function () {
  beforeEach(function () {
    FakeRecognition.made = [];
  });

  it("listens on the device only, and hands over final results", function () {
    const heard: string[] = [];
    const listener = new WebSpeechListener(
      track,
      (t) => heard.push(t),
      () => assert.fail("no failure expected"),
      SR,
    );
    listener.start(["semaphore"]);
    const r = latest();
    assert.isTrue(r.processLocally);
    assert.isTrue(r.continuous);
    assert.isTrue(r.started);
    r.say("maybe it's sema", false);
    r.say(" maybe it's semaphore ");
    assert.deepEqual(heard, ["maybe it's semaphore"]);
    listener.stop();
  });

  it("starts again when recognition ends on its own, not once stopped", function () {
    const listener = new WebSpeechListener(track, ignore, ignore, SR);
    listener.start([]);
    latest().end();
    assert.lengthOf(FakeRecognition.made, 2);
    listener.stop();
    assert.lengthOf(FakeRecognition.made, 2);
  });

  it("doesn't double up when stopped and started quickly", function () {
    const listener = new WebSpeechListener(track, ignore, ignore, SR);
    listener.start([]);
    const first = latest();
    listener.stop();
    listener.start([]);
    // The first one's end arrives late; it mustn't start a third
    first.end();
    assert.lengthOf(FakeRecognition.made, 2);
    listener.stop();
  });

  it("restarts with new phrases when the words change", function () {
    const listener = new WebSpeechListener(track, ignore, ignore, SR);
    listener.start(["one"]);
    listener.setVocabulary(["one"]);
    assert.lengthOf(FakeRecognition.made, 1);
    listener.setVocabulary(["one", "two"]);
    assert.lengthOf(FakeRecognition.made, 2);
    listener.stop();
  });

  it("gives up on a real error, not on silence", function () {
    const fail = sinon.spy();
    const listener = new WebSpeechListener(track, ignore, fail, SR);
    listener.start([]);
    latest().dispatchEvent(
      Object.assign(new Event("error"), { error: "no-speech" }),
    );
    latest().end();
    assert.isFalse(fail.called);
    latest().dispatchEvent(
      Object.assign(new Event("error"), { error: "language-not-supported" }),
    );
    latest().end();
    assert.isTrue(fail.calledOnceWith("language-not-supported"));
    assert.lengthOf(FakeRecognition.made, 2);
  });
});

describe("WebSpeechSession", function () {
  let clock: sinon.SinonFakeTimers;
  beforeEach(function () {
    FakeRecognition.made = [];
    clock = sinon.useFakeTimers();
  });
  afterEach(function () {
    clock.restore();
  });

  const session = (report: (w: string[]) => Promise<void>) => {
    const states: string[] = [];
    const s = new WebSpeechSession(
      track,
      {
        vocabulary: () => ["semaphore", "pigpen"],
        phrases: () => ["semaphore"],
        rewrite: (text) => text.replaceAll("sema for", "semaphore"),
        report,
        onState: (state) => states.push(state),
        now: () => clock.now,
      },
      SR,
    );
    return { s, states };
  };

  it("reports only windows around possible words, rewritten first", async function () {
    const report = sinon.stub().resolves();
    const { s } = session(report);
    s.start();
    latest().say("nothing to see here");
    latest().say("that looks like sema for to me");
    await clock.tickAsync(0);
    assert.isTrue(report.calledOnce);
    assert.deepEqual(report.firstCall.args[0], [
      "that looks like semaphore to me",
    ]);
    s.stop();
  });

  it("keeps reports apart", async function () {
    const report = sinon.stub().resolves();
    const { s } = session(report);
    s.start();
    latest().say("semaphore");
    await clock.tickAsync(0);
    latest().say("pigpen");
    await clock.tickAsync(REPORT_INTERVAL_MS - 1);
    assert.equal(report.callCount, 1);
    await clock.tickAsync(1);
    assert.equal(report.callCount, 2);
    s.stop();
  });

  it("stops listening while paused", function () {
    const report = sinon.stub().resolves();
    const { s, states } = session(report);
    s.start();
    s.setPaused(true);
    assert.isTrue(latest().ended);
    s.setPaused(false);
    assert.isFalse(latest().ended);
    assert.deepEqual(states, ["listening", "paused", "listening"]);
    s.stop();
  });
});
