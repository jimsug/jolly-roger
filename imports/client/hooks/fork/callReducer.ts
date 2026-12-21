import type {
  Action,
  AudioState,
  CallJoinState,
  CallState,
} from "../useCallState";

export type JoinCallOptions = {
  muted?: boolean;
};

// The fork's actions, part of useCallState's Action. withForkActions handles
// them before upstream's reducer sees anything.
export type ForkCallAction =
  // Idempotent form of toggle-mute for push-to-talk, whose keydown and keyup
  // dispatch independently and may land after the call has ended
  | { type: "set-muted"; muted: boolean }
  | { type: "set-deafened"; deafened: boolean };

// Sent by useForkCallState's joinCall just before it calls upstream's, so
// the join-call that follows knows whether to start muted
export type JoinOptionsAction = { type: "join-options"; muted: boolean };

export type ForkCallState = CallState & {
  // From the last join-options, until its join-call arrives
  joinMuted?: boolean;
};

// CallJoinState.IN_CALL, spelled out because this file can only take types
// from useCallState (which imports it); the type keeps the two in step
const IN_CALL: `${CallJoinState.IN_CALL}` = "call";
export const isInCall = (state: CallState) =>
  (state.callState as string) === IN_CALL;

type Reducer = (state: CallState, action: Action) => CallState;

export function withForkActions(reducer: Reducer) {
  return (
    state: ForkCallState,
    action: Action | JoinOptionsAction,
  ): ForkCallState => {
    switch (action.type) {
      case "join-options":
        return { ...state, joinMuted: action.muted };
      case "join-call": {
        const joined = reducer(state, action);
        if (!state.joinMuted) {
          return joined;
        }
        // A mute the user chose, so there's no muted-on-join notice to show
        return {
          ...joined,
          joinMuted: false,
          audioControls: {
            muted: true,
            deafened: false,
          },
          allowInitialPeerStateNotification: false,
        };
      }
      case "leave-call":
      case "reset": {
        // A join still capturing keeps its option, as it would have if the
        // option rode on its join-call
        const left = reducer(state, action);
        return state.joinMuted ? { ...left, joinMuted: true } : left;
      }
      case "set-muted":
        if (!isInCall(state) || state.audioControls.muted === action.muted) {
          return state;
        }
        return {
          ...state,
          audioControls: {
            muted: action.muted,
            // Unmuting undeafens, as toggle-mute does; muting leaves a deafen
            // in place so undeafening later doesn't open the mic
            deafened: action.muted ? state.audioControls.deafened : false,
          },
          allowInitialPeerStateNotification: false,
          remoteMutedBy: undefined,
        };
      case "set-deafened":
        if (
          !isInCall(state) ||
          state.audioControls.deafened === action.deafened
        ) {
          return state;
        }
        return {
          ...state,
          audioControls: {
            muted: state.audioControls.muted,
            deafened: action.deafened,
          },
          allowInitialPeerStateNotification: false,
          remoteMutedBy: undefined,
        };
      default:
        return reducer(state, action);
    }
  };
}

// Joining muted silences the capture before anything can consume it: a
// layout effect, so it runs before any component's passive effects. Once a
// producer exists, upstream's pause effect keeps the tracks in step with the
// mute state.
export const silenceMutedJoin = (
  audioState: AudioState | undefined,
  muted: boolean,
) => {
  if (muted) {
    audioState?.mediaSource?.getAudioTracks().forEach((track) => {
      track.enabled = false;
    });
  }
};
