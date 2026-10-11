import { Random } from "meteor/random";
import type { DiscordAccountType } from "../lib/models/DiscordAccount";

// A voice call lives in one tab: the puzzle page that joined it holds the
// microphone and the audio. This channel lets the browser's other Jolly Roger
// tabs see that call and control it. The tab in the call is the owner; it
// publishes the call's state and a heartbeat every second. Every other tab is
// a mirror; it shows what the owner published while the heartbeat is fresh,
// and sends commands back for the owner to carry out. Only the set of people
// speaking travels, never audio.

export const HEARTBEAT_MS = 1000;
// A mirror drops the call after four missed heartbeats
export const OWNER_DEAD_AFTER_MS = 4 * HEARTBEAT_MS;
// A tab that yielded to a newer call waits longer still before taking the
// channel back, so one late heartbeat can't swap ownership between two
// calls that are both still running
export const RETAKE_AFTER_MS = 6 * HEARTBEAT_MS;
const WATCHDOG_MS = HEARTBEAT_MS / 2;

export type BrowserCallPerson = {
  userId: string;
  displayName: string;
  discordAccount?: DiscordAccountType | undefined;
  isSelf: boolean;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
};

export type BrowserCallState = {
  huntId: string;
  puzzleId: string;
  // Undefined until the puzzle has loaded
  puzzleTitle: string | undefined;
  people: BrowserCallPerson[];
  // Effectively muted: explicitly muted or deafened
  muted: boolean;
  deafened: boolean;
  // The owning tab's full call panel is on screen, so its own chip isn't
  // needed there
  panelVisible: boolean;
};

// Mute and deafen carry the state wanted rather than toggling, so a command
// that crosses a state change in flight can't flip the call the wrong way
export type BrowserCallCommand =
  | { command: "set-muted"; muted: boolean }
  | { command: "set-deafened"; deafened: boolean }
  | { command: "leave" }
  | { command: "find-me" };

export type BrowserCallMessage =
  | {
      kind: "state";
      from: string;
      claimedAt: number;
      state: BrowserCallState;
    }
  | { kind: "ended"; from: string }
  | { kind: "command"; from: string; to: string; command: BrowserCallCommand };

export interface BrowserCallTransport {
  post(message: BrowserCallMessage): void;
  subscribe(listener: (message: BrowserCallMessage) => void): () => void;
  close(): void;
}

// What a tab shows: the call this browser is in, and whether this tab is the
// one holding it. Undefined while the browser is in no call.
export type BrowserCallView =
  | { state: BrowserCallState; isOwner: boolean }
  | undefined;

const channelName = () =>
  `jolly-roger-call:${typeof window === "undefined" ? "" : window.location.origin}`;

export const broadcastChannelTransport = (
  name = channelName(),
): BrowserCallTransport => {
  const channel = new BroadcastChannel(name);
  return {
    // BroadcastChannel takes no target origin: it is scoped to this one
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    post: (message) => channel.postMessage(message),
    subscribe: (listener) => {
      const onMessage = (event: MessageEvent<BrowserCallMessage>) =>
        listener(event.data);
      channel.addEventListener("message", onMessage);
      return () => channel.removeEventListener("message", onMessage);
    },
    close: () => channel.close(),
  };
};

// Where BroadcastChannel is missing, a write to localStorage reaches the
// other tabs as a storage event (never the writing tab, like the channel).
// The nonce makes each write a change, as writing the same value twice
// fires nothing.
export const storageTransport = (key = channelName()): BrowserCallTransport => {
  let nonce = 0;
  return {
    post: (message) => {
      nonce += 1;
      localStorage.setItem(key, JSON.stringify({ nonce, message }));
    },
    subscribe: (listener) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key || !event.newValue) {
          return;
        }
        try {
          const parsed = JSON.parse(event.newValue) as {
            message: BrowserCallMessage;
          };
          listener(parsed.message);
        } catch {
          // Someone else's write under our key; nothing to do
        }
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    },
    close: () => localStorage.removeItem(key),
  };
};

const defaultTransport = () =>
  typeof BroadcastChannel === "undefined"
    ? storageTransport()
    : broadcastChannelTransport();

// Newer claims win, so the tab the user most recently joined from keeps the
// channel; equal timestamps fall back to the ids so both sides agree.
const outranks = (
  a: { claimedAt: number; id: string },
  b: { claimedAt: number; id: string },
) => a.claimedAt > b.claimedAt || (a.claimedAt === b.claimedAt && a.id > b.id);

// The state is small and plain, so a serialised comparison does
const statesEqual = (a: BrowserCallState, b: BrowserCallState) =>
  JSON.stringify(a) === JSON.stringify(b);

type Claim = {
  claimedAt: number;
  state: BrowserCallState;
  onCommand: (command: BrowserCallCommand) => void;
  // A newer claim from another tab has won the channel; this one stays
  // quiet until that tab's call ends
  yielded: boolean;
};

type Remote = {
  from: string;
  claimedAt: number;
  state: BrowserCallState;
  lastSeen: number;
};

// One tab's end of the channel. There is one per tab (see getBrowserCallTab),
// but the test harness makes more to stand in for other tabs.
export class BrowserCallTab {
  readonly id: string;

  private readonly transport: BrowserCallTransport;

  private readonly now: () => number;

  private claim: Claim | undefined;

  private remote: Remote | undefined;

  private heartbeat: ReturnType<typeof setInterval> | undefined;

  private readonly watchdog: ReturnType<typeof setInterval>;

  private readonly unsubscribe: () => void;

  private readonly listeners = new Set<() => void>();

  private snapshot: BrowserCallView;

  constructor({
    id = Random.id(),
    transport = defaultTransport(),
    now = Date.now,
  }: {
    id?: string;
    transport?: BrowserCallTransport;
    now?: () => number;
  } = {}) {
    this.id = id;
    this.transport = transport;
    this.now = now;
    this.unsubscribe = transport.subscribe((message) =>
      this.onMessage(message),
    );
    this.watchdog = setInterval(() => this.checkRemote(), WATCHDOG_MS);
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", this.onPageHide);
    }
  }

  // The call this browser is in, as this tab sees it. Stable between changes
  // so React can read it from useSyncExternalStore.
  getSnapshot = (): BrowserCallView => this.snapshot;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get isOwner() {
    return this.claim !== undefined && !this.claim.yielded;
  }

  // This tab has joined a call: take the channel and start publishing.
  claimCall(
    state: BrowserCallState,
    onCommand: (command: BrowserCallCommand) => void,
  ) {
    this.claim = {
      claimedAt: this.now(),
      state,
      onCommand,
      yielded: false,
    };
    this.remote = undefined;
    this.startHeartbeat();
    this.postState();
    this.notify();
  }

  // The owner's state has changed; a no-op in a tab that owns no call.
  publish(state: BrowserCallState) {
    if (!this.claim) {
      return;
    }
    this.claim.state = state;
    if (!this.claim.yielded) {
      this.postState();
    }
    this.notify();
  }

  // This tab's call has ended.
  releaseCall() {
    if (!this.claim) {
      return;
    }
    const wasOwner = !this.claim.yielded;
    this.claim = undefined;
    this.stopHeartbeat();
    if (wasOwner) {
      this.transport.post({ kind: "ended", from: this.id });
    }
    this.notify();
  }

  // Carried out here when this tab owns the call, otherwise sent to the tab
  // that does.
  send(command: BrowserCallCommand) {
    if (this.claim && !this.claim.yielded) {
      this.claim.onCommand(command);
    } else if (this.remote) {
      this.transport.post({
        kind: "command",
        from: this.id,
        to: this.remote.from,
        command,
      });
    }
  }

  close() {
    this.releaseCall();
    this.unsubscribe();
    clearInterval(this.watchdog);
    if (typeof window !== "undefined") {
      window.removeEventListener("pagehide", this.onPageHide);
    }
    this.transport.close();
  }

  private readonly onPageHide = () => {
    // Closing the tab mid-call: tell the mirrors now rather than leaving
    // them to notice the heartbeat stop
    if (this.claim && !this.claim.yielded) {
      this.transport.post({ kind: "ended", from: this.id });
    }
  };

  private onMessage(message: BrowserCallMessage) {
    if (message.from === this.id) {
      return;
    }
    switch (message.kind) {
      case "state":
        this.onRemoteState(message);
        break;
      case "ended":
        if (this.remote?.from === message.from) {
          this.dropRemote();
        }
        break;
      case "command":
        if (message.to === this.id && this.claim && !this.claim.yielded) {
          this.claim.onCommand(message.command);
        }
        break;
      default:
        break;
    }
  }

  private onRemoteState(
    message: Extract<BrowserCallMessage, { kind: "state" }>,
  ) {
    const theirs = { claimedAt: message.claimedAt, id: message.from };
    if (this.claim && !this.claim.yielded) {
      const ours = { claimedAt: this.claim.claimedAt, id: this.id };
      if (outranks(ours, theirs)) {
        // An older claim that hasn't seen ours yet; showing it ours makes it
        // yield now rather than at the next heartbeat
        this.postState();
        return;
      }
      this.claim.yielded = true;
      this.stopHeartbeat();
    }
    if (this.remote && this.remote.from !== message.from) {
      const current = {
        claimedAt: this.remote.claimedAt,
        id: this.remote.from,
      };
      if (outranks(current, theirs)) {
        return;
      }
    }
    // A heartbeat arrives as a fresh copy of the same state; keeping the
    // object already held means the snapshot, and so the chip, only changes
    // when the call does
    const unchanged =
      this.remote?.from === message.from &&
      statesEqual(this.remote.state, message.state);
    this.remote = {
      from: message.from,
      claimedAt: message.claimedAt,
      state: unchanged ? this.remote!.state : message.state,
      lastSeen: this.now(),
    };
    this.notify();
  }

  private checkRemote() {
    if (!this.remote) {
      return;
    }
    const silentFor = this.now() - this.remote.lastSeen;
    const deadAfter = this.claim?.yielded
      ? RETAKE_AFTER_MS
      : OWNER_DEAD_AFTER_MS;
    if (silentFor > deadAfter) {
      this.dropRemote();
    }
  }

  private dropRemote() {
    this.remote = undefined;
    if (this.claim?.yielded) {
      // The newer tab's call is over and ours is still running, so take the
      // channel back
      this.claim.yielded = false;
      this.claim.claimedAt = this.now();
      this.startHeartbeat();
      this.postState();
    }
    this.notify();
  }

  private postState() {
    if (!this.claim) {
      return;
    }
    this.transport.post({
      kind: "state",
      from: this.id,
      claimedAt: this.claim.claimedAt,
      state: this.claim.state,
    });
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => this.postState(), HEARTBEAT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeat !== undefined) {
      clearInterval(this.heartbeat);
      this.heartbeat = undefined;
    }
  }

  private notify() {
    const next: BrowserCallView =
      this.claim && !this.claim.yielded
        ? { state: this.claim.state, isOwner: true }
        : this.remote
          ? { state: this.remote.state, isOwner: false }
          : undefined;
    const previous = this.snapshot;
    if (
      previous === next ||
      (previous &&
        next &&
        previous.state === next.state &&
        previous.isOwner === next.isOwner)
    ) {
      return;
    }
    this.snapshot = next;
    this.listeners.forEach((listener) => {
      listener();
    });
  }
}

let defaultTab: BrowserCallTab | undefined;

// This tab's end of the channel, made on first use.
export const getBrowserCallTab = () => {
  defaultTab ??= new BrowserCallTab();
  return defaultTab;
};

// Raised in the owning tab when a mirror asks where the call is. A click on
// it focuses this tab, which the browser allows because the click is the
// user's gesture here; nothing else a page does can raise another tab.
export const raiseFindMeNotification = (title: string, body: string) => {
  if (globalThis.Notification?.permission !== "granted") {
    return undefined;
  }
  let notification: Notification;
  try {
    notification = new Notification(title, {
      body,
      tag: "jolly-roger-call",
    });
  } catch {
    // Chrome on Android has the constructor but throws from it; only a
    // service worker may show notifications there
    return undefined;
  }
  notification.addEventListener("click", () => {
    window.focus();
    notification.close();
  });
  return notification;
};
