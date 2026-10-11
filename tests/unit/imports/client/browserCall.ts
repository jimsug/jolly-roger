import { assert } from "chai";
import sinon from "sinon";
import type {
  BrowserCallCommand,
  BrowserCallMessage,
  BrowserCallState,
  BrowserCallTransport,
} from "../../../../imports/client/browserCall";
import {
  BrowserCallTab,
  HEARTBEAT_MS,
  OWNER_DEAD_AFTER_MS,
  RETAKE_AFTER_MS,
  raiseFindMeNotification,
} from "../../../../imports/client/browserCall";

// An in-memory stand-in for the BroadcastChannel: every transport hears
// each post but its own, as a copy the way the channel delivers one, and a
// cut transport's posts go nowhere, like a tab that has crashed or stalled,
// until it's restored.
const makeBus = () => {
  type End = {
    listeners: Set<(message: BrowserCallMessage) => void>;
    cut: boolean;
  };
  const ends = new Set<End>();
  const transport = (): BrowserCallTransport & {
    cut: () => void;
    restore: () => void;
  } => {
    const end: End = { listeners: new Set(), cut: false };
    ends.add(end);
    return {
      post: (message) => {
        if (end.cut) {
          return;
        }
        ends.forEach((other) => {
          if (other !== end) {
            other.listeners.forEach((listener) =>
              listener(structuredClone(message)),
            );
          }
        });
      },
      subscribe: (listener) => {
        end.listeners.add(listener);
        return () => {
          end.listeners.delete(listener);
        };
      },
      close: () => {
        ends.delete(end);
      },
      cut: () => {
        end.cut = true;
      },
      restore: () => {
        end.cut = false;
      },
    };
  };
  return { transport };
};

const callState = (
  overrides: Partial<BrowserCallState> = {},
): BrowserCallState => ({
  huntId: "hunt",
  puzzleId: "puzzle",
  puzzleTitle: "Thermodynamic Pastries",
  people: [],
  muted: false,
  deafened: false,
  panelVisible: true,
  ...overrides,
});

describe("browserCall", function () {
  let clock: sinon.SinonFakeTimers;
  let bus: ReturnType<typeof makeBus>;
  let tabs: BrowserCallTab[];

  // A tab on the bus, closed after the test
  const tab = (id: string) => {
    const transport = bus.transport();
    const made = new BrowserCallTab({
      id,
      transport,
      now: () => Date.now(),
    });
    tabs.push(made);
    return { tab: made, transport };
  };

  beforeEach(function () {
    // Only what the channel uses, so Mocha's own timeouts keep running
    clock = sinon.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "Date"],
    });
    bus = makeBus();
    tabs = [];
  });

  afterEach(function () {
    tabs.forEach((t) => t.close());
    clock.restore();
  });

  it("mirrors the owner's state in the other tab", function () {
    const { tab: owner } = tab("owner");
    const { tab: mirror } = tab("mirror");
    const changes: number[] = [];
    mirror.subscribe(() => changes.push(Date.now()));

    assert.isUndefined(mirror.getSnapshot());
    owner.claimCall(callState(), () => undefined);
    assert.isTrue(owner.isOwner);
    assert.deepEqual(owner.getSnapshot(), {
      state: callState(),
      isOwner: true,
    });
    assert.deepEqual(mirror.getSnapshot(), {
      state: callState(),
      isOwner: false,
    });
    assert.isFalse(mirror.isOwner);

    owner.publish(callState({ muted: true }));
    assert.deepEqual(mirror.getSnapshot(), {
      state: callState({ muted: true }),
      isOwner: false,
    });
    assert.lengthOf(changes, 2);

    // A tab opened later hears the next heartbeat
    const { tab: late } = tab("late");
    assert.isUndefined(late.getSnapshot());
    const before = mirror.getSnapshot();
    clock.tick(HEARTBEAT_MS);
    assert.deepEqual(late.getSnapshot(), {
      state: callState({ muted: true }),
      isOwner: false,
    });
    // A heartbeat that changes nothing doesn't wake the mirror
    assert.strictEqual(mirror.getSnapshot(), before);
    assert.lengthOf(changes, 2);
  });

  it("carries each command to the owner, and acts directly there", function () {
    const { tab: owner } = tab("owner");
    const { tab: mirror } = tab("mirror");
    const commands: BrowserCallCommand[] = [];
    owner.claimCall(callState(), (command) => commands.push(command));

    mirror.send({ command: "set-muted", muted: true });
    mirror.send({ command: "set-deafened", deafened: true });
    mirror.send({ command: "leave" });
    mirror.send({ command: "find-me" });
    assert.deepEqual(commands, [
      { command: "set-muted", muted: true },
      { command: "set-deafened", deafened: true },
      { command: "leave" },
      { command: "find-me" },
    ]);

    owner.send({ command: "set-muted", muted: false });
    assert.deepEqual(commands[4], { command: "set-muted", muted: false });

    // Nothing to send to once the call has ended
    owner.releaseCall();
    assert.isUndefined(mirror.getSnapshot());
    mirror.send({ command: "set-muted", muted: true });
    assert.lengthOf(commands, 5);
  });

  it("carries the state wanted, so a repeated command changes nothing", function () {
    const { tab: owner } = tab("owner");
    const { tab: mirror } = tab("mirror");
    let muted = false;
    owner.claimCall(callState(), (command) => {
      if (command.command === "set-muted") {
        muted = command.muted;
      }
    });

    mirror.send({ command: "set-muted", muted: true });
    assert.isTrue(muted);
    mirror.send({ command: "set-muted", muted: true });
    assert.isTrue(muted);
  });

  it("drops the call after four missed heartbeats, or at once when told it ended", function () {
    const { tab: owner, transport } = tab("owner");
    const { tab: mirror } = tab("mirror");
    owner.claimCall(callState(), () => undefined);

    // Heartbeats keep it alive
    clock.tick(HEARTBEAT_MS * 5);
    assert.isDefined(mirror.getSnapshot());

    // The owner's tab dies right after a heartbeat
    transport.cut();
    clock.tick(OWNER_DEAD_AFTER_MS - HEARTBEAT_MS / 2);
    assert.isDefined(mirror.getSnapshot());
    clock.tick(HEARTBEAT_MS * 1.5);
    assert.isUndefined(mirror.getSnapshot());

    // Whereas a call that ends properly says so
    const { tab: another } = tab("another");
    another.claimCall(callState(), () => undefined);
    assert.isDefined(mirror.getSnapshot());
    another.releaseCall();
    assert.isUndefined(mirror.getSnapshot());
  });

  it("gives a double join to the newer claim, and back when that ends", function () {
    const { tab: first } = tab("first");
    const { tab: second } = tab("second");
    const { tab: mirror } = tab("mirror");
    const firstCommands: BrowserCallCommand[] = [];
    const secondCommands: BrowserCallCommand[] = [];

    first.claimCall(callState({ puzzleTitle: "First" }), (command) =>
      firstCommands.push(command),
    );
    clock.tick(10);
    second.claimCall(callState({ puzzleTitle: "Second" }), (command) =>
      secondCommands.push(command),
    );

    assert.isTrue(second.isOwner);
    assert.isFalse(first.isOwner);
    assert.deepEqual(first.getSnapshot(), {
      state: callState({ puzzleTitle: "Second" }),
      isOwner: false,
    });
    assert.deepEqual(mirror.getSnapshot(), {
      state: callState({ puzzleTitle: "Second" }),
      isOwner: false,
    });

    // The older tab's call is still running but stays quiet
    first.publish(callState({ puzzleTitle: "First", muted: true }));
    clock.tick(HEARTBEAT_MS * 2);
    assert.equal(mirror.getSnapshot()?.state.puzzleTitle, "Second");

    // Commands reach the newer tab, from the older one too
    mirror.send({ command: "set-muted", muted: true });
    first.send({ command: "set-deafened", deafened: true });
    assert.deepEqual(secondCommands, [
      { command: "set-muted", muted: true },
      { command: "set-deafened", deafened: true },
    ]);
    assert.deepEqual(firstCommands, []);

    // When the newer call ends the older one takes the channel back
    second.releaseCall();
    assert.isTrue(first.isOwner);
    assert.deepEqual(mirror.getSnapshot(), {
      state: callState({ puzzleTitle: "First", muted: true }),
      isOwner: false,
    });
    mirror.send({ command: "leave" });
    assert.deepEqual(firstCommands, [{ command: "leave" }]);
  });

  it("rides out a gap in the heartbeat shorter than the drop window", function () {
    const { tab: first } = tab("first");
    const { tab: second, transport } = tab("second");
    const { tab: mirror } = tab("mirror");
    first.claimCall(callState({ puzzleTitle: "First" }), () => undefined);
    clock.tick(10);
    second.claimCall(callState({ puzzleTitle: "Second" }), () => undefined);
    assert.isFalse(first.isOwner);

    // The owner stalls for a couple of beats, then its heartbeat comes back
    transport.cut();
    clock.tick(OWNER_DEAD_AFTER_MS - 2 * HEARTBEAT_MS);
    assert.equal(mirror.getSnapshot()?.state.puzzleTitle, "Second");
    assert.isFalse(first.isOwner);
    transport.restore();
    clock.tick(HEARTBEAT_MS * 2);
    assert.equal(mirror.getSnapshot()?.state.puzzleTitle, "Second");
    assert.isTrue(second.isOwner);
    assert.isFalse(first.isOwner);
  });

  it("takes the channel back only after the owner has been silent longer than the drop window", function () {
    const { tab: first } = tab("first");
    const { tab: second, transport } = tab("second");
    const { tab: mirror } = tab("mirror");
    first.claimCall(callState({ puzzleTitle: "First" }), () => undefined);
    clock.tick(10);
    second.claimCall(callState({ puzzleTitle: "Second" }), () => undefined);
    assert.isFalse(first.isOwner);

    // The owner's tab dies: a plain mirror drops the call at the ordinary
    // window, while the yielded tab waits longer before taking it back
    transport.cut();
    clock.tick(OWNER_DEAD_AFTER_MS + HEARTBEAT_MS / 2);
    assert.isUndefined(mirror.getSnapshot());
    assert.isFalse(first.isOwner);
    clock.tick(RETAKE_AFTER_MS - OWNER_DEAD_AFTER_MS - HEARTBEAT_MS / 2);
    assert.isFalse(first.isOwner);
    clock.tick(HEARTBEAT_MS);
    assert.isTrue(first.isOwner);
    assert.equal(mirror.getSnapshot()?.state.puzzleTitle, "First");
  });

  describe("find-me", function () {
    class FakeNotification {
      static permission: NotificationPermission = "granted";

      static instances: FakeNotification[] = [];

      private readonly clickListeners: (() => void)[] = [];

      close = sinon.fake();

      addEventListener(_type: "click", listener: () => void) {
        this.clickListeners.push(listener);
      }

      click() {
        this.clickListeners.forEach((listener) => listener());
      }

      constructor(
        readonly title: string,
        readonly options: NotificationOptions | undefined,
      ) {
        FakeNotification.instances.push(this);
      }
    }

    const original = Object.getOwnPropertyDescriptor(window, "Notification");
    let focus: sinon.SinonStub;

    beforeEach(function () {
      FakeNotification.instances = [];
      FakeNotification.permission = "granted";
      Object.defineProperty(window, "Notification", {
        value: FakeNotification,
        configurable: true,
        writable: true,
      });
      focus = sinon.stub(window, "focus");
    });

    afterEach(function () {
      focus.restore();
      if (original) {
        Object.defineProperty(window, "Notification", original);
      } else {
        delete (window as { Notification?: unknown }).Notification;
      }
    });

    it("raises a notification in the owning tab whose click focuses it", function () {
      const { tab: owner } = tab("owner");
      const { tab: mirror } = tab("mirror");
      owner.claimCall(callState(), (command) => {
        if (command.command === "find-me") {
          raiseFindMeNotification(
            "Your call on Thermodynamic Pastries is in this tab",
            "Click to go to it.",
          );
        }
      });

      mirror.send({ command: "find-me" });
      assert.lengthOf(FakeNotification.instances, 1);
      const notification = FakeNotification.instances[0]!;
      assert.equal(
        notification.title,
        "Your call on Thermodynamic Pastries is in this tab",
      );
      assert.equal(notification.options?.body, "Click to go to it.");

      notification.click();
      assert.isTrue(focus.calledOnce);
      assert.isTrue(notification.close.calledOnce);
    });

    it("raises nothing without permission", function () {
      FakeNotification.permission = "denied";
      assert.isUndefined(raiseFindMeNotification("title", "body"));
      assert.lengthOf(FakeNotification.instances, 0);
    });

    it("raises nothing where the constructor throws, as on Android", function () {
      Object.defineProperty(window, "Notification", {
        value: class {
          static permission: NotificationPermission = "granted";

          constructor() {
            throw new TypeError("Illegal constructor");
          }
        },
        configurable: true,
        writable: true,
      });
      assert.isUndefined(raiseFindMeNotification("title", "body"));
    });
  });
});
