import type { CallState } from "../hooks/useCallState";
import { CallJoinState } from "../hooks/useCallState";

// The local mic and the call's AudioContext, for anything that listens to
// what this user is saying (the speaking detector, the spectrum, and later a
// transcriber). Only while in the call. Muting disables the track rather
// than stopping it, so a tap hears silence while muted.
export type MicTap = {
  audioContext: AudioContext;
  localStream: MediaStream;
};

export default function micTap(state: CallState): MicTap | undefined {
  if (state.callState !== CallJoinState.IN_CALL) {
    return undefined;
  }
  const { audioContext, mediaSource } = state.audioState;
  if (!audioContext || !mediaSource) {
    return undefined;
  }
  return { audioContext, localStream: mediaSource };
}
