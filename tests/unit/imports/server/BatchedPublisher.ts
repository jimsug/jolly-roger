import { assert } from "chai";
import sinon from "sinon";
import BatchedPublisher, {
  PRESENCE_BATCH_MS,
} from "../../../../imports/server/BatchedPublisher";
import StubSubscription from "../../../lib/StubSubscription";

type Call =
  | ["added" | "changed", string, string, Record<string, any>]
  | ["removed", string, string];

// A StubSubscription that also notes each call it gets, in order
class RecordingSubscription extends StubSubscription {
  calls: Call[] = [];

  override added(collection: string, id: string, fields: Record<string, any>) {
    this.calls.push(["added", collection, id, fields]);
    super.added(collection, id, fields);
  }

  override changed(
    collection: string,
    id: string,
    fields: Record<string, any>,
  ) {
    this.calls.push(["changed", collection, id, fields]);
    super.changed(collection, id, fields);
  }

  override removed(collection: string, id: string) {
    this.calls.push(["removed", collection, id]);
    super.removed(collection, id);
  }
}

// Fakes just the timers the publisher sets, and only for a test's synchronous
// body, so no other code's timers end up on the fake clock
function withClock(fn: (clock: sinon.SinonFakeTimers) => void) {
  const clock = sinon.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout"],
  });
  try {
    fn(clock);
  } finally {
    clock.restore();
  }
}

// What a subscription's client ends up with. Meteor drops a field changed to
// undefined, where StubSubscription keeps it as undefined, so leave those out
// (and collections left empty).
function finalState(sub: StubSubscription) {
  const state: Record<string, Record<string, Record<string, any>>> = {};
  for (const [collection, docs] of sub.data) {
    if (docs.size === 0) continue;
    const collectionState: Record<string, Record<string, any>> = {};
    for (const [id, fields] of docs) {
      collectionState[id] = Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined),
      );
    }
    state[collection] = collectionState;
  }
  return state;
}

// Deterministic, so a failure can be replayed
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

describe("BatchedPublisher", function () {
  it("sends everything before ready straight through", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.added("counts", "a", { value: 1 });
      out.changed("counts", "a", { value: 2 });
      out.added("counts", "b", { value: 1 });
      out.removed("counts", "b");
      assert.deepEqual(sub.calls, [
        ["added", "counts", "a", { value: 1 }],
        ["changed", "counts", "a", { value: 2 }],
        ["added", "counts", "b", { value: 1 }],
        ["removed", "counts", "b"],
      ]);
      assert.equal(clock.countTimers(), 0);
    });
  });

  it("holds changes after ready and sends each document's once", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.added("counts", "a", { value: 0 });
      out.ready();
      sub.calls = [];

      for (let value = 1; value <= 10; value++) {
        out.changed("counts", "a", { value });
      }
      out.added("counts", "b", { value: 0 });
      out.changed("counts", "b", { value: 3 });

      clock.tick(PRESENCE_BATCH_MS - 1);
      assert.deepEqual(sub.calls, [], "Nothing goes out within the interval");

      clock.tick(1);
      assert.deepEqual(sub.calls, [
        ["changed", "counts", "a", { value: 10 }],
        ["added", "counts", "b", { value: 3 }],
      ]);
      assert.equal(clock.countTimers(), 0, "Idle once flushed");
    });
  });

  it("sends at most once per interval", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.ready();

      out.added("subscribers", "a", { visible: true });
      clock.tick(PRESENCE_BATCH_MS / 2);
      out.changed("subscribers", "a", { visible: false });
      clock.tick(PRESENCE_BATCH_MS / 2);
      assert.deepEqual(sub.calls, [
        ["added", "subscribers", "a", { visible: false }],
      ]);

      clock.tick(PRESENCE_BATCH_MS / 5);
      out.changed("subscribers", "a", { visible: true });
      clock.tick(PRESENCE_BATCH_MS - 1);
      assert.lengthOf(sub.calls, 1, "The next change waits its own interval");
      clock.tick(1);
      assert.deepEqual(sub.calls.at(-1), [
        "changed",
        "subscribers",
        "a",
        { visible: true },
      ]);
    });
  });

  it("sends nothing for someone who comes and goes within the interval", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.ready();

      out.added("subscribers", "a", { visible: true });
      out.changed("subscribers", "a", { visible: false });
      out.removed("subscribers", "a");
      clock.tick(PRESENCE_BATCH_MS);
      assert.deepEqual(sub.calls, []);
    });
  });

  it("sends a remove and an add for a document removed and added again", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.added("subscribers", "a", { visible: true, side: "board" });
      out.ready();
      sub.calls = [];

      out.removed("subscribers", "a");
      out.added("subscribers", "a", { visible: false });
      clock.tick(PRESENCE_BATCH_MS);
      assert.deepEqual(sub.calls, [
        ["removed", "subscribers", "a"],
        ["added", "subscribers", "a", { visible: false }],
      ]);
      assert.deepEqual(finalState(sub), {
        subscribers: { a: { visible: false } },
      });
    });
  });

  it("clears a field changed to undefined", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.added("subscribers", "a", { visible: true, side: "board" });
      out.ready();
      out.changed("subscribers", "a", { side: undefined });
      out.added("subscribers", "b", { visible: true, side: "sheet" });
      out.changed("subscribers", "b", { side: undefined });
      clock.tick(PRESENCE_BATCH_MS);
      assert.deepEqual(finalState(sub), {
        subscribers: { a: { visible: true }, b: { visible: true } },
      });
    });
  });

  it("stops its timer and drops what it held when the subscription stops", function () {
    withClock((clock) => {
      const sub = new RecordingSubscription();
      const out = new BatchedPublisher(sub);
      out.ready();
      out.added("counts", "a", { value: 1 });
      assert.equal(clock.countTimers(), 1);

      sub.stop();
      assert.equal(clock.countTimers(), 0);
      out.changed("counts", "a", { value: 2 });
      out.added("counts", "b", { value: 1 });
      assert.equal(clock.countTimers(), 0, "Nothing new is scheduled");
      clock.tick(PRESENCE_BATCH_MS * 5);
      assert.deepEqual(sub.calls, []);
    });
  });

  it("ends with what the client would have had unbatched", function () {
    const random = seededRandom(20261218);
    const pick = <T>(values: readonly T[]): T =>
      values[Math.floor(random() * values.length)]!;
    const ids = ["a", "b", "c", "d"];
    const randomFields = (allowUndefined: boolean) => {
      const fields: Record<string, any> = {};
      for (const key of ["visible", "side", "value"]) {
        if (random() < 0.5) {
          fields[key] =
            allowUndefined && random() < 0.25 ? undefined : pick([1, 2, 3]);
        }
      }
      return fields;
    };

    withClock((clock) => {
      for (let round = 0; round < 50; round++) {
        const direct = new RecordingSubscription();
        const batchedSub = new RecordingSubscription();
        const out = new BatchedPublisher(batchedSub);
        const present = new Set<string>();

        const step = (ready: boolean) => {
          const id = pick(ids);
          if (!present.has(id)) {
            const fields = randomFields(false);
            direct.added("docs", id, fields);
            out.added("docs", id, fields);
            present.add(id);
          } else if (random() < 0.3) {
            direct.removed("docs", id);
            out.removed("docs", id);
            present.delete(id);
          } else {
            const fields = randomFields(true);
            direct.changed("docs", id, fields);
            out.changed("docs", id, fields);
          }
          if (ready && random() < 0.1) {
            clock.tick(random() * PRESENCE_BATCH_MS * 1.5);
          }
        };

        for (let i = 0; i < 5; i++) step(false);
        out.ready();
        for (let i = 0; i < 40; i++) step(true);
        clock.tick(PRESENCE_BATCH_MS);

        assert.deepEqual(finalState(batchedSub), finalState(direct));
        assert.isAtMost(batchedSub.calls.length, direct.calls.length);
        assert.equal(clock.countTimers(), 0);
      }
    });
  });
});
