import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import MeteorUsers from "../../../lib/models/MeteorUsers";
import type {
  BrowserCallCommand,
  BrowserCallPerson,
  BrowserCallState,
} from "../../browserCall";
import { raiseFindMeNotification } from "../../browserCall";
import { useBrowserCallTab } from "../useBrowserCall";
import type { Action, CallState } from "../useCallState";
import useSpeakingPeers from "../useSpeakingPeers";
import type { JoinCallOptions } from "./callReducer";
import { isInCall } from "./callReducer";

// A join asked for while another tab of this browser holds a call: the page
// shows it, and the user confirms (hanging that call up first) or cancels
export type JoinElsewherePrompt = {
  call: BrowserCallState;
  confirm: () => void;
  cancel: () => void;
};

// The state to publish, with each person's speaking flag read from the
// store; keys line up with people by index
const withSpeaking = (
  state: BrowserCallState,
  speakingKeys: string[],
  speaking: ReadonlySet<string>,
): BrowserCallState => {
  if (speaking.size === 0) {
    return state;
  }
  return {
    ...state,
    people: state.people.map((person, i) =>
      !person.muted && speaking.has(speakingKeys[i]!)
        ? { ...person, speaking: true }
        : person,
    ),
  };
};

// The browser's other tabs: while in a call, this tab owns the call channel
// (browserCall.ts). It publishes the call on every change and carries out
// the commands the other tabs send back. Returns the joinCall to hand out,
// which asks first while another tab holds a call, and that question.
export default function useBrowserCallOwner({
  huntId,
  puzzleId,
  puzzleTitle,
  panelVisible,
  state,
  dispatch,
  joinCall,
}: {
  huntId: string;
  puzzleId: string;
  puzzleTitle: string | undefined;
  panelVisible: boolean;
  state: CallState;
  dispatch: React.Dispatch<Action>;
  joinCall: (options?: JoinCallOptions) => void;
}) {
  const inCall = isInCall(state);
  const browserCallTab = useBrowserCallTab();
  const { t } = useTranslation();

  const selfStream = state.audioState?.mediaSource;
  const speakingStreams = useMemo(() => {
    const streams = new Map<string, MediaStream>();
    if (inCall && selfStream) {
      streams.set("self", selfStream);
    }
    state.peerStreams.forEach((stream, peerId) => {
      streams.set(peerId, stream);
    });
    return streams;
  }, [inCall, selfStream, state.peerStreams]);
  const speaking = useSpeakingPeers({
    audioContext: inCall ? state.audioState?.audioContext : undefined,
    streams: speakingStreams,
  });

  const effectivelyMuted =
    state.audioControls.muted || state.audioControls.deafened;
  const { deafened } = state.audioControls;
  // The people on the call, each with the key their stream has in the
  // speaking store; the speaking flags themselves are filled in at publish
  // time so an utterance doesn't re-render the page
  const { people, speakingKeys } = useTracker((): {
    people: BrowserCallPerson[];
    speakingKeys: string[];
  } => {
    if (!inCall) {
      return { people: [], speakingKeys: [] };
    }
    const self = Meteor.user();
    const selfPerson: BrowserCallPerson[] = self
      ? [
          {
            userId: self._id,
            displayName: self.displayName ?? "",
            discordAccount: self.discordAccount,
            isSelf: true,
            muted: effectivelyMuted,
            deafened,
            speaking: false,
          },
        ]
      : [];
    const others = state.otherPeers.map((peer): BrowserCallPerson => {
      const user = MeteorUsers.findOne(peer.createdBy);
      return {
        userId: peer.createdBy,
        displayName: user?.displayName ?? "",
        discordAccount: user?.discordAccount,
        isSelf: false,
        muted: peer.muted,
        deafened: peer.deafened,
        speaking: false,
      };
    });
    return {
      people: [...selfPerson, ...others],
      speakingKeys: [
        ...selfPerson.map(() => "self"),
        ...state.otherPeers.map((peer) => peer._id),
      ],
    };
  }, [inCall, state.otherPeers, effectivelyMuted, deafened]);

  const browserCallState = useMemo(
    (): BrowserCallState => ({
      huntId,
      puzzleId,
      puzzleTitle,
      people,
      muted: effectivelyMuted,
      deafened,
      panelVisible,
    }),
    [
      huntId,
      puzzleId,
      puzzleTitle,
      people,
      effectivelyMuted,
      deafened,
      panelVisible,
    ],
  );

  // The channel's callbacks read through refs so the claim isn't redone on
  // every change
  const stateRef = useRef(state);
  stateRef.current = state;
  const browserCallStateRef = useRef(browserCallState);
  browserCallStateRef.current = browserCallState;
  const speakingKeysRef = useRef(speakingKeys);
  speakingKeysRef.current = speakingKeys;
  // The find-me notification showing, if any, so it can go when the call
  // does
  const findMeNotification = useRef<Notification>(undefined);
  const onBrowserCallCommand = useCallback(
    (command: BrowserCallCommand) => {
      const current = stateRef.current;
      if (!isInCall(current)) {
        return;
      }
      switch (command.command) {
        case "set-muted":
          // Unmuting undeafens too, as the panel's own mute button does
          if (!command.muted && current.audioControls.deafened) {
            dispatch({ type: "set-deafened", deafened: false });
          }
          dispatch({ type: "set-muted", muted: command.muted });
          break;
        case "set-deafened":
          dispatch({ type: "set-deafened", deafened: command.deafened });
          break;
        case "leave":
          dispatch({ type: "leave-call" });
          break;
        case "find-me":
          findMeNotification.current?.close();
          findMeNotification.current = raiseFindMeNotification(
            t(
              "callChip.findMe.title",
              "Your call on {{puzzle}} is in this tab",
              {
                puzzle:
                  browserCallStateRef.current.puzzleTitle ??
                  t("callChip.thisPuzzle", "this puzzle"),
              },
            ),
            t("callChip.findMe.body", "Click to go to it."),
          );
          break;
        default:
          break;
      }
    },
    [dispatch, t],
  );
  const onBrowserCallCommandRef = useRef(onBrowserCallCommand);
  onBrowserCallCommandRef.current = onBrowserCallCommand;

  useEffect(() => {
    if (!inCall) {
      return undefined;
    }
    browserCallTab.claimCall(
      withSpeaking(
        browserCallStateRef.current,
        speakingKeysRef.current,
        speaking.get(),
      ),
      (command) => onBrowserCallCommandRef.current(command),
    );
    return () => {
      browserCallTab.releaseCall();
      findMeNotification.current?.close();
      findMeNotification.current = undefined;
    };
  }, [inCall, browserCallTab, speaking]);
  // Published on every change of the call, and again whenever the set of
  // people speaking changes
  useEffect(() => {
    const publish = () => {
      browserCallTab.publish(
        withSpeaking(browserCallState, speakingKeys, speaking.get()),
      );
    };
    publish();
    return speaking.subscribe(publish);
  }, [browserCallTab, browserCallState, speakingKeys, speaking]);

  // One call per browser: a join while another tab holds a call waits on
  // the user's say-so, whatever button asked for it
  const [pendingJoin, setPendingJoin] = useState<{
    options: JoinCallOptions | undefined;
    call: BrowserCallState;
  }>();
  const requestJoin = useCallback(
    (options?: JoinCallOptions) => {
      const view = browserCallTab.getSnapshot();
      if (view && !view.isOwner) {
        setPendingJoin({ options, call: view.state });
        return;
      }
      joinCall(options);
    },
    [browserCallTab, joinCall],
  );
  const joinElsewhere = useMemo(
    (): JoinElsewherePrompt | undefined =>
      pendingJoin && {
        call: pendingJoin.call,
        confirm: () => {
          setPendingJoin(undefined);
          browserCallTab.send({ command: "leave" });
          joinCall(pendingJoin.options);
        },
        cancel: () => {
          setPendingJoin(undefined);
        },
      },
    [pendingJoin, browserCallTab, joinCall],
  );

  return { joinCall: requestJoin, joinElsewhere };
}
