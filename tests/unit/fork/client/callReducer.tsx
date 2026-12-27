import { act, cleanup, renderHook } from "@testing-library/react";
import { assert } from "chai";
import type React from "react";
import { useCallback, useReducer } from "react";
import sinon from "sinon";
import { BrowserCallTab } from "../../../../imports/client/browserCall";
import {
  silenceMutedJoin,
  withForkActions,
} from "../../../../imports/client/hooks/fork/callReducer";
import useForkCallState from "../../../../imports/client/hooks/fork/useForkCallState";
import { BrowserCallTabContext } from "../../../../imports/client/hooks/useBrowserCall";
import type { AudioState } from "../../../../imports/client/hooks/useCallState";
import {
  CallJoinState,
  INITIAL_STATE,
  reducer as upstreamReducer,
} from "../../../../imports/client/hooks/useCallState";
import type { PeerType } from "../../../../imports/lib/models/mediasoup/Peers";
import { LoggedIn, stubMeteorUser } from "./loggedIn";

const reducer = withForkActions(upstreamReducer);

const peer = (
  id: string,
  initialPeerState: PeerType["initialPeerState"],
): PeerType => ({
  _id: id,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: "user",
  createdServer: "server",
  hunt: "hunt",
  call: "puzzle",
  tab: "tab",
  initialPeerState,
  muted: initialPeerState !== "active",
  deafened: initialPeerState === "deafened",
  deleted: false,
});

// The reducer only carries these along, so nothing here needs real ones
const audioState = {
  audioContext: undefined,
  mediaSource: undefined,
} as unknown as AudioState;
// As useForkCallState's joinCall does it: the option, then upstream's join
const join = (muted = false) =>
  reducer(reducer(INITIAL_STATE, { type: "join-options", muted }), {
    type: "join-call",
    audioState,
  });

const noAudioContext = undefined as unknown as AudioContext;

describe("useCallState reducer with the fork's actions", function () {
  describe("join-call", function () {
    it("joins unmuted by default", function () {
      const state = join();
      assert.equal(state.callState, CallJoinState.IN_CALL);
      assert.isFalse(state.audioControls.muted);
      assert.isTrue(state.allowInitialPeerStateNotification);
    });

    it("starts the call muted when asked, with no muted-on-join notice", function () {
      const state = join(true);
      assert.equal(state.callState, CallJoinState.IN_CALL);
      assert.isTrue(state.audioControls.muted);
      assert.isFalse(state.audioControls.deafened);
      assert.isFalse(state.allowInitialPeerStateNotification);
    });
  });

  describe("set-peers", function () {
    it("applies an active initial peer state to a normal join", function () {
      const state = reducer(join(), {
        type: "set-peers",
        selfPeer: peer("self", "active"),
        otherPeers: [],
      });
      assert.isFalse(state.audioControls.muted);
    });

    it("does not unmute a muted join when the server says active", function () {
      const state = reducer(join(true), {
        type: "set-peers",
        selfPeer: peer("self", "active"),
        otherPeers: [],
      });
      assert.isTrue(state.audioControls.muted);
      assert.isFalse(state.allowInitialPeerStateNotification);
    });

    it("keeps a mute chosen while joining when the server says active", function () {
      // A push-to-talk press and release before the peer document arrives
      const pressed = reducer(join(true), { type: "set-muted", muted: false });
      const released = reducer(pressed, { type: "set-muted", muted: true });
      const joined = reducer(released, {
        type: "set-peers",
        selfPeer: peer("self", "active"),
        otherPeers: [],
      });
      assert.isTrue(joined.audioControls.muted);

      // Joining unmuted and muting straight away is a choice too
      const muted = reducer(join(), { type: "toggle-mute" });
      assert.isTrue(
        reducer(muted, {
          type: "set-peers",
          selfPeer: peer("self", "active"),
          otherPeers: [],
        }).audioControls.muted,
      );
    });

    it("leaves a press held across the join to its release", function () {
      const pressed = reducer(join(true), { type: "set-muted", muted: false });
      const joined = reducer(pressed, {
        type: "set-peers",
        selfPeer: peer("self", "active"),
        otherPeers: [],
      });
      assert.isFalse(joined.audioControls.muted);
      const released = reducer(joined, { type: "set-muted", muted: true });
      assert.isTrue(released.audioControls.muted);
    });

    it("keeps a deafen chosen while joining when the server says active", function () {
      const deafened = reducer(join(), { type: "toggle-deafen" });
      const joined = reducer(deafened, {
        type: "set-peers",
        selfPeer: peer("self", "active"),
        otherPeers: [],
      });
      assert.isTrue(joined.audioControls.deafened);
    });

    it("still honours a server-imposed mute on a normal join, with its notice", function () {
      const state = reducer(join(), {
        type: "set-peers",
        selfPeer: peer("self", "muted"),
        otherPeers: [],
      });
      assert.isTrue(state.audioControls.muted);
      assert.isTrue(state.allowInitialPeerStateNotification);
    });
  });

  describe("toggle-mute", function () {
    it("forgets the muted join once the user unmutes", function () {
      const joined = reducer(join(true), {
        type: "set-peers",
        selfPeer: peer("self", "active"),
        otherPeers: [],
      });
      const unmuted = reducer(joined, { type: "toggle-mute" });
      assert.isFalse(unmuted.audioControls.muted);
      assert.isFalse(unmuted.allowInitialPeerStateNotification);

      // A reconnect that hands back an active peer state must not re-mute
      const reconnected = reducer(unmuted, {
        type: "set-peers",
        selfPeer: peer("self-again", "active"),
        otherPeers: [],
      });
      assert.isFalse(reconnected.audioControls.muted);
    });

    it("can re-mute afterwards without reviving the join choice", function () {
      const unmuted = reducer(join(true), { type: "toggle-mute" });
      const remuted = reducer(unmuted, { type: "toggle-mute" });
      assert.isTrue(remuted.audioControls.muted);
      assert.isFalse(remuted.allowInitialPeerStateNotification);
    });
  });

  describe("set-muted", function () {
    it("unmutes a muted join and forgets the join choice", function () {
      const state = reducer(join(true), { type: "set-muted", muted: false });
      assert.isFalse(state.audioControls.muted);
      assert.isFalse(state.audioControls.deafened);
      assert.isFalse(state.allowInitialPeerStateNotification);
    });

    it("re-mutes afterwards", function () {
      const unmuted = reducer(join(true), {
        type: "set-muted",
        muted: false,
      });
      const remuted = reducer(unmuted, { type: "set-muted", muted: true });
      assert.isTrue(remuted.audioControls.muted);
      assert.isFalse(remuted.allowInitialPeerStateNotification);
    });

    it("is a no-op when already in the requested state", function () {
      const joined = join(true);
      assert.strictEqual(
        reducer(joined, { type: "set-muted", muted: true }),
        joined,
      );
      const unmuted = join();
      assert.strictEqual(
        reducer(unmuted, { type: "set-muted", muted: false }),
        unmuted,
      );
    });

    it("leaves the call muted when told twice", function () {
      const once = reducer(join(), { type: "set-muted", muted: true });
      const twice = reducer(once, { type: "set-muted", muted: true });
      assert.strictEqual(twice, once);
      assert.isTrue(twice.audioControls.muted);
    });

    it("is a no-op outside a call, unlike toggle-mute", function () {
      // A push-to-talk keyup can land after a navigation has reset the call
      const reset = reducer(join(true), { type: "reset" });
      assert.strictEqual(
        reducer(reset, { type: "set-muted", muted: true }),
        reset,
      );
      assert.strictEqual(
        reducer(INITIAL_STATE, { type: "set-muted", muted: false }),
        INITIAL_STATE,
      );
      assert.throws(() => reducer(reset, { type: "toggle-mute" }));
    });

    it("keeps a deafen in place when muting", function () {
      const deafened = reducer(join(), { type: "toggle-deafen" });
      const muted = reducer(deafened, { type: "set-muted", muted: true });
      assert.isTrue(muted.audioControls.muted);
      assert.isTrue(muted.audioControls.deafened);
      // Undeafening afterwards must not open the mic
      const undeafened = reducer(muted, { type: "toggle-deafen" });
      assert.isTrue(undeafened.audioControls.muted);
      assert.isFalse(undeafened.audioControls.deafened);
    });

    it("undeafens when unmuting, as toggle-mute does", function () {
      const deafened = reducer(join(true), { type: "toggle-deafen" });
      const unmuted = reducer(deafened, { type: "set-muted", muted: false });
      assert.isFalse(unmuted.audioControls.muted);
      assert.isFalse(unmuted.audioControls.deafened);
    });

    it("keeps a remote mute's notice when the re-mute is redundant", function () {
      const remoteMuted = reducer(
        reducer(join(true), { type: "set-muted", muted: false }),
        { type: "set-remote-muted", remoteMutedBy: "operator" },
      );
      const released = reducer(remoteMuted, {
        type: "set-muted",
        muted: true,
      });
      assert.strictEqual(released, remoteMuted);
      assert.equal(released.remoteMutedBy, "operator");
    });
  });

  it("clears the choice on leaving the call", function () {
    const state = reducer(join(true), { type: "leave-call" });
    assert.equal(state.callState, CallJoinState.CHAT_ONLY);
    assert.isFalse(state.allowInitialPeerStateNotification);
    assert.isFalse(state.audioControls.muted);
  });
  describe("set-deafened", function () {
    it("deafens and undeafens without touching the mute", function () {
      const deafened = reducer(join(true), {
        type: "set-deafened",
        deafened: true,
      });
      assert.isTrue(deafened.audioControls.deafened);
      assert.isTrue(deafened.audioControls.muted);
      assert.isFalse(deafened.allowInitialPeerStateNotification);
      const undeafened = reducer(deafened, {
        type: "set-deafened",
        deafened: false,
      });
      assert.isFalse(undeafened.audioControls.deafened);
      assert.isTrue(undeafened.audioControls.muted);
    });

    it("is a no-op when already in the requested state, and outside a call", function () {
      const joined = join();
      assert.strictEqual(
        reducer(joined, { type: "set-deafened", deafened: false }),
        joined,
      );
      assert.strictEqual(
        reducer(INITIAL_STATE, { type: "set-deafened", deafened: true }),
        INITIAL_STATE,
      );
    });
  });
});

describe("joining muted", function () {
  it("only applies to the join that asked", function () {
    const muted = join(true);
    assert.isTrue(muted.audioControls.muted);
    const left = reducer(muted, { type: "leave-call" });
    assert.strictEqual(left, INITIAL_STATE);
    const again = reducer(left, { type: "join-call", audioState });
    assert.isFalse(again.audioControls.muted);
  });

  it("survives a reset while the capture is pending", function () {
    const asked = reducer(INITIAL_STATE, { type: "join-options", muted: true });
    const reset = reducer(asked, { type: "reset" });
    const joined = reducer(reset, { type: "join-call", audioState });
    assert.isTrue(joined.audioControls.muted);
    assert.isFalse(joined.allowInitialPeerStateNotification);
  });

  it("silences the capture only for a muted join", function () {
    const track = { enabled: true };
    const mediaSource = {
      getAudioTracks: () => [track],
    } as unknown as MediaStream;
    silenceMutedJoin({ audioContext: noAudioContext, mediaSource }, false);
    assert.isTrue(track.enabled);
    silenceMutedJoin({ audioContext: noAudioContext, mediaSource }, true);
    assert.isFalse(track.enabled);
    silenceMutedJoin(undefined, true);
  });
});

describe("useForkCallState", function () {
  let tab: BrowserCallTab;

  beforeEach(function () {
    stubMeteorUser();
    tab = new BrowserCallTab({
      // Alone in the browser: nothing to hear, and posts go nowhere
      transport: {
        post: () => undefined,
        subscribe: () => () => undefined,
        close: () => undefined,
      },
    });
  });

  afterEach(function () {
    cleanup();
    sinon.restore();
    tab.close();
  });

  // useCallState's own part stood in for by a join that captures at once
  const renderCall = (track: { enabled: boolean }) => {
    const mediaSource = {
      getAudioTracks: () => [track],
      getTracks: () => [track],
    } as unknown as MediaStream;
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <LoggedIn>
        <BrowserCallTabContext value={tab}>{children}</BrowserCallTabContext>
      </LoggedIn>
    );
    return renderHook(
      () => {
        const [state, dispatch] = useReducer(
          withForkActions(upstreamReducer),
          INITIAL_STATE,
        );
        const joinCall = useCallback(() => {
          dispatch({
            type: "join-call",
            audioState: { audioContext: noAudioContext, mediaSource },
          });
        }, []);
        const fork = useForkCallState({
          huntId: "hunt",
          puzzleId: "puzzle",
          state,
          dispatch,
          joinCall,
        });
        return { state, ...fork };
      },
      { wrapper },
    );
  };

  it("joins muted when asked, with the capture silenced", function () {
    const track = { enabled: true };
    const { result } = renderCall(track);
    act(() => {
      result.current.joinCall({ muted: true });
    });
    assert.equal(result.current.state.callState, CallJoinState.IN_CALL);
    assert.isTrue(result.current.state.audioControls.muted);
    assert.isFalse(result.current.state.allowInitialPeerStateNotification);
    assert.isFalse(track.enabled);
    assert.isTrue(tab.getSnapshot()?.state.muted);
  });

  it("joins unmuted otherwise, leaving the capture alone", function () {
    const track = { enabled: true };
    const { result } = renderCall(track);
    act(() => {
      result.current.joinCall();
    });
    assert.isFalse(result.current.state.audioControls.muted);
    assert.isTrue(track.enabled);
    assert.isTrue(tab.getSnapshot()?.isOwner);
  });
});
