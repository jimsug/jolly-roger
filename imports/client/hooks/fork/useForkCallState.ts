import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import Puzzles from "../../../lib/models/Puzzles";
import { trace } from "../../tracing";
import type { Action } from "../useCallState";
import useMediaSessionMute from "../useMediaSessionMute";
import type {
  ForkCallState,
  JoinCallOptions,
  JoinOptionsAction,
} from "./callReducer";
import { isInCall, silenceMutedJoin } from "./callReducer";
import useBrowserCallOwner from "./useBrowserCallOwner";

export type { ForkCallAction, JoinCallOptions } from "./callReducer";
export { withForkActions } from "./callReducer";

export type ForkCallStateOptions = {
  // Whether the full call panel is on screen in this tab, so the navbar's
  // chip knows to stay out of its way
  panelVisible?: boolean;
};

// The fork's side of useCallState, called at the end of it: joining muted,
// the call channel to the browser's other tabs (useBrowserCallOwner) and
// the media-key mute toggle. Its joinCall replaces upstream's.
export default function useForkCallState({
  huntId,
  puzzleId,
  panelVisible = true,
  state,
  dispatch,
  joinCall: upstreamJoinCall,
}: ForkCallStateOptions & {
  huntId: string;
  puzzleId: string;
  // From useReducer(withForkActions(reducer))
  state: ForkCallState;
  dispatch: React.Dispatch<Action | JoinOptionsAction>;
  joinCall: () => void;
}) {
  const { t } = useTranslation();
  const puzzleTitle = useTracker(
    () => Puzzles.findOne(puzzleId)?.title,
    [puzzleId],
  );
  const inCall = isInCall(state);

  const joinCall = useCallback(
    (options?: JoinCallOptions) => {
      const muted = options?.muted ?? false;
      trace("useCallState joinCall options", { muted });
      dispatch({ type: "join-options", muted });
      upstreamJoinCall();
    },
    [dispatch, upstreamJoinCall],
  );
  // Once per join, when the capture arrives
  const mutedRef = useRef(false);
  mutedRef.current = inCall && state.audioControls.muted;
  const { audioState } = state;
  useLayoutEffect(() => {
    silenceMutedJoin(audioState, mutedRef.current);
  }, [audioState]);

  const owner = useBrowserCallOwner({
    huntId,
    puzzleId,
    puzzleTitle,
    panelVisible,
    state,
    dispatch,
    joinCall,
  });

  // The keyboard's play/pause key toggles mute while in a call
  const stateRef = useRef(state);
  stateRef.current = state;
  const onToggleMute = useCallback(() => {
    if (isInCall(stateRef.current)) {
      dispatch({ type: "toggle-mute" });
    }
  }, [dispatch]);
  useMediaSessionMute({
    inCall,
    title: puzzleTitle ?? t("callChip.thisPuzzle", "this puzzle"),
    onToggleMute,
  });

  return owner;
}

export type ForkCallStateResult = ReturnType<typeof useForkCallState>;
