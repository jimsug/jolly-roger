import { Meteor } from "meteor/meteor";
import { useSubscribe, useTracker } from "meteor/react-meteor-data";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons/faCaretDown";
import { faCaretRight } from "@fortawesome/free-solid-svg-icons/faCaretRight";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import type { ReactNode } from "react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import Flags from "../../Flags";
import { RECENT_ACTIVITY_TIME_WINDOW_MS } from "../../lib/config/webrtc";
import type { DiscordAccountType } from "../../lib/models/DiscordAccount";
import MeteorUsers from "../../lib/models/MeteorUsers";
import CallHistories from "../../lib/models/mediasoup/CallHistories";
import Peers from "../../lib/models/mediasoup/Peers";
import type { ViewerStatus } from "../../lib/presenceStatus";
import { viewerStatus } from "../../lib/presenceStatus";
import relativeTimeFormat from "../../lib/relativeTimeFormat";
import micTap from "../audio/micTap";
import type { Action, CallState, JoinCallOptions } from "../hooks/useCallState";
import { CallJoinState } from "../hooks/useCallState";
import useDocumentVisible from "../hooks/useDocumentVisible";
import useNow from "../hooks/useNow";
import usePushToTalk from "../hooks/usePushToTalk";
import useSubscribeAvatars from "../hooks/useSubscribeAvatars";
import { Subscribers } from "../subscribers";
import { trace } from "../tracing";
import useVoiceTranscription from "../voice/useVoiceTranscription";
import Avatar from "./Avatar";
import CallSection from "./CallSection";
import { PersonActions, SideBadge, useSideWords } from "./PersonActions";
import { usePersonSide } from "./puzzleSides";
import { PuzzlePagePadding } from "./styling/constants";
import {
  AVActions,
  AVButton,
  ChatterSubsection,
  ChatterSubsectionHeader,
  PeopleItemDiv,
  PeopleListDiv,
} from "./styling/PeopleComponents";

// Viewers are listed online first, then idle, then away

const TranscribingNotice = styled.div`
  font-size: 0.8em;
  margin: 0.25rem 0;
  color: ${({ theme }) => theme.colors.text};
  opacity: 0.8;
`;
const VIEWER_STATUS_RANK: Record<ViewerStatus, number> = {
  online: 0,
  idle: 1,
  away: 2,
};

interface ViewerSubscriber {
  user: string;
  name: string | undefined;
  discordAccount: DiscordAccountType | undefined;
  customAvatar: string | undefined;
  tab: string | undefined;
  // Viewers only; callers get no dot
  status?: ViewerStatus;
}

interface PersonBoxProps extends ViewerSubscriber {
  children?: ReactNode;
  popperBoundaryRef: React.RefObject<HTMLElement | null>;
}

const ActivityDot = styled.div<{ $status: ViewerStatus }>`
  position: absolute;
  bottom: 0;
  right: 0;
  width: 12px;
  height: 12px;
  border: 2px solid ${({ theme }) => theme.colors.chatterSectionBackground};
  background-color: ${({ $status, theme }) => {
    switch ($status) {
      case "online":
        return theme.colors.presence.online;
      case "idle":
        return theme.colors.presence.idle;
      case "away":
        return theme.colors.presence.away;
      default:
        return $status satisfies never;
    }
  }};
  z-index: 1;
`;

const ViewerPersonBox = ({
  user,
  name,
  discordAccount,
  customAvatar,
  children,
  status,
  popperBoundaryRef,
}: PersonBoxProps) => {
  const id = useId();
  const { t } = useTranslation();
  const side = usePersonSide(user);
  const sideWords = useSideWords();
  const isSelf = user === Meteor.userId();

  let statusSuffix = "";
  if (status === "idle") {
    statusSuffix = t("chat.viewerIdle", " (idle)");
  } else if (status === "away") {
    statusSuffix = t("chat.viewerAway", " (away)");
  }

  return (
    <OverlayTrigger
      placement="bottom"
      popperConfig={{
        modifiers: [
          {
            name: "preventOverflow",
            enabled: true,
            options: {
              boundary: popperBoundaryRef.current,
              padding: 0,
            },
          },
        ],
      }}
      overlay={
        <Tooltip id={id}>
          {name}
          {side && `, ${sideWords(side)}`}
          {statusSuffix}
        </Tooltip>
      }
    >
      <PeopleItemDiv>
        <PersonActions user={user} side={isSelf ? undefined : side}>
          <Avatar
            _id={user}
            displayName={name}
            discordAccount={discordAccount}
            customAvatar={customAvatar}
            size={44}
          />
        </PersonActions>
        {children}
        {side && <SideBadge side={side} />}
        {status && <ActivityDot $status={status} />}
      </PeopleItemDiv>
    </OverlayTrigger>
  );
};

const PeopleListHeader = styled(ChatterSubsectionHeader)`
  padding-left: 1rem;
  text-indent: -1rem;
`;

const ChatterSection = styled.section`
  flex: 0;
  background-color: ${({ theme }) => theme.colors.chatterSectionBackground};
  font-size: 12px;
  line-height: 12px;
  padding: ${PuzzlePagePadding};
`;

// ChatPeople is the component that deals with all user presence and
// WebRTC call subscriptions, state, and visualization.
const ChatPeople = ({
  huntId,
  puzzleId,
  disabled,
  onHeightChange,
  callState,
  callDispatch,
  joinCall,
}: {
  huntId: string;
  puzzleId: string;
  disabled: boolean;
  onHeightChange: () => void;
  callState: CallState;
  callDispatch: React.Dispatch<Action>;
  joinCall: (options?: JoinCallOptions) => void;
}) => {
  const chatterRef = useRef<HTMLDivElement>(null);

  const { audioControls } = callState;
  const tap = micTap(callState);
  const voice = useVoiceTranscription({
    huntId,
    puzzleId,
    tap,
    peerId: callState.selfPeer?._id,
    muted: audioControls.muted || audioControls.deafened,
  });

  const [callersExpanded, setCallersExpanded] = useState(true);
  const [viewersExpanded, setViewersExpanded] = useState(true);

  const subscriberTopic = `puzzle:${puzzleId}`;
  const subscribersLoading = useSubscribe("subscribers.fetch", subscriberTopic);
  const callMembersLoading = useSubscribe(
    "mediasoup:metadata",
    huntId,
    puzzleId,
  );
  const avatarsLoading = useSubscribeAvatars(huntId);

  const loading =
    subscribersLoading() || callMembersLoading() || avatarsLoading();

  // A note on this feature flag: we still do the subs for call *metadata* for
  // simplicity even when webrtc is flagged off; we simply avoid rendering
  // anything in the UI (which prevents clients from subbing to 'mediasoup:join'
  // or doing signalling).
  const rtcDisabled = useTracker(() => Flags.active("disable.webrtc"), []);

  const recentVoiceActivity = useTracker(
    () => CallHistories.findOne({ call: puzzleId })?.lastActivity,
    [puzzleId],
  );
  const [voiceActivityRelative, setVoiceActivityRelative] = useState<string>();

  const { t } = useTranslation();

  // Viewer status dots age out, so refresh them every minute while the tab is
  // visible
  const visible = useDocumentVisible();
  const now = useNow(visible ? 60 * 1000 : null);

  useEffect(() => {
    let interval: number | undefined;
    if (recentVoiceActivity) {
      const formatter = () =>
        relativeTimeFormat(recentVoiceActivity, t, {
          minimumUnit: Meteor.isDevelopment ? "second" : "minute",
        });
      setVoiceActivityRelative(formatter());
      interval = Meteor.setInterval(() => {
        setVoiceActivityRelative(formatter());
      }, RECENT_ACTIVITY_TIME_WINDOW_MS);
    }
    return () => {
      if (interval) {
        Meteor.clearInterval(interval);
      }
    };
  }, [recentVoiceActivity, t]);

  // Said before joining, so nobody is transcribed without knowing
  const someoneTranscribing = useTracker(
    () => !!Peers.findOne({ hunt: huntId, call: puzzleId, transcribing: true }),
    [huntId, puzzleId],
  );

  const { unknown, viewers, rtcViewers } = useTracker(() => {
    if (loading) {
      return {
        unknown: 0,
        viewers: [],
        rtcViewers: [],
        selfPeer: undefined,
      };
    }

    let unknownCount = 0;
    const viewersAcc: ViewerSubscriber[] = [];

    const rtcViewersAcc: ViewerSubscriber[] = [];
    const rtcViewerIndex: Record<string, boolean> = {};

    const rtcParticipants = Peers.find({
      hunt: huntId,
      call: puzzleId,
    }).fetch();
    rtcParticipants.forEach((p) => {
      const user = MeteorUsers.findOne(p.createdBy);
      if (!user?.displayName) {
        unknownCount += 1;
        return;
      }

      // If the same user is joined twice (from two different tabs), dedupe in
      // the viewer listing. (We include both in rtcParticipants still.)
      rtcViewersAcc.push({
        user: user._id,
        name: user.displayName,
        discordAccount: user.discordAccount,
        customAvatar: user.customAvatar,
        tab: p.tab,
      });
      rtcViewerIndex[user._id] = true;
    });

    Subscribers.find({ name: subscriberTopic }).forEach((s) => {
      if (rtcViewerIndex[s.user]) {
        // already counted among rtcViewers, don't duplicate
        return;
      }

      const user = MeteorUsers.findOne(s.user);
      if (!user?.displayName) {
        unknownCount += 1;
        return;
      }

      viewersAcc.push({
        user: s.user,
        name: user.displayName,
        discordAccount: user.discordAccount,
        customAvatar: user.customAvatar,
        tab: undefined,
        status: viewerStatus(s, now),
      });
    });

    viewersAcc.sort(
      (a, b) =>
        VIEWER_STATUS_RANK[a.status ?? "online"] -
        VIEWER_STATUS_RANK[b.status ?? "online"],
    );

    return {
      unknown: unknownCount,
      viewers: viewersAcc,
      rtcViewers: rtcViewersAcc,
    };
  }, [loading, subscriberTopic, huntId, puzzleId, now]);

  const toggleCallersExpanded = useCallback(() => {
    setCallersExpanded((prevState) => {
      return !prevState;
    });
  }, []);

  const toggleViewersExpanded = useCallback(() => {
    setViewersExpanded((prevState) => {
      return !prevState;
    });
  }, []);

  const { muted, deafened } = audioControls;

  const onJoinCall = useCallback(() => {
    joinCall();
  }, [joinCall]);

  const onJoinCallMuted = useCallback(() => {
    joinCall({ muted: true });
  }, [joinCall]);

  usePushToTalk({
    inCall: callState.callState === CallJoinState.IN_CALL,
    audioControls,
    callDispatch,
  });

  useLayoutEffect(() => {
    trace("ChatPeople useLayoutEffect", {
      loading,
      rtcViewers: rtcViewers.length,
      viewers: viewers.length,
      callersExpanded,
      viewersExpanded,
      callState,
      voiceActivityRelative,
    });
    // Notify parent whenever we might have changed size:
    // * on viewers or rtcViewers counts change
    // * on expand/collapse of the callers or viewers
    // * when joining the audiocall
    onHeightChange();
  }, [
    onHeightChange,
    loading,
    rtcViewers.length,
    viewers.length,
    callersExpanded,
    viewersExpanded,
    callState,
    voiceActivityRelative,
    // Note: disabled is unused in the effect, but we want the parent to
    // re-render when anything might have changed our rendered size
    disabled,
  ]);

  trace("ChatPeople render", { loading });

  if (loading) {
    return null;
  }

  // TODO: find osme way to factor this out other than "immediately invoked fat-arrow function"
  const callersSubsection = (() => {
    const callersHeaderIcon = callersExpanded ? faCaretDown : faCaretRight;
    switch (callState.callState) {
      case CallJoinState.CHAT_ONLY:
      case CallJoinState.REQUESTING_STREAM: {
        const joinLabel =
          rtcViewers.length > 0
            ? t("audio.joinCall", "Join audio call")
            : t("audio.startCall", "Start audio call");
        return (
          <>
            <AVActions>
              <AVButton variant="primary" size="sm" onClick={onJoinCall}>
                {joinLabel}
              </AVButton>
              {rtcViewers.length > 0 && (
                <AVButton
                  variant="secondary"
                  size="sm"
                  onClick={onJoinCallMuted}
                >
                  {t("audio.joinMuted", "Join muted")}
                </AVButton>
              )}
            </AVActions>
            {someoneTranscribing && (
              <TranscribingNotice>
                {t(
                  "audio.voice.someoneTranscribing",
                  "Someone in this call has their device listening for teammates' dingwords in what they say.",
                )}
              </TranscribingNotice>
            )}
            <ChatterSubsection>
              <PeopleListHeader onClick={toggleCallersExpanded}>
                <FontAwesomeIcon icon={callersHeaderIcon} />
                {`${rtcViewers.length} ${t("audio.caller", { count: rtcViewers.length })}`}
                {voiceActivityRelative && (
                  <>
                    {` (${t("audio.lastVoiceActivity", "last voice activity")}: `}
                    {voiceActivityRelative})
                  </>
                )}
              </PeopleListHeader>
              <PeopleListDiv $collapsed={!callersExpanded}>
                {rtcViewers.map((viewer) => (
                  <ViewerPersonBox
                    key={`person-${viewer.user}-${viewer.tab}`}
                    popperBoundaryRef={chatterRef}
                    {...viewer}
                  />
                ))}
              </PeopleListDiv>
            </ChatterSubsection>
          </>
        );
      }
      case CallJoinState.IN_CALL:
        // In the call, the tap is always there (joinCall sets both halves)
        if (!tap) {
          return null;
        }
        return (
          <CallSection
            muted={muted || deafened}
            deafened={deafened}
            audioContext={tap.audioContext}
            localStream={tap.localStream}
            callersExpanded={callersExpanded}
            onToggleCallersExpanded={toggleCallersExpanded}
            callState={callState}
            callDispatch={callDispatch}
            voice={voice}
          />
        );
      case CallJoinState.STREAM_ERROR:
        return <div>{`ERROR GETTING MIC: ${callState.error?.message}`}</div>;
      default:
        // Unreachable.  TypeScript knows this, but oxlint doesn't.
        return <div />;
    }
  })();

  const totalViewers = viewers.length + unknown;
  const viewersHeaderIcon = viewersExpanded ? faCaretDown : faCaretRight;
  return (
    <ChatterSection>
      {!rtcDisabled && !disabled && callersSubsection}
      <ChatterSubsection ref={chatterRef}>
        <PeopleListHeader onClick={toggleViewersExpanded}>
          <FontAwesomeIcon icon={viewersHeaderIcon} />
          {`${totalViewers} ${t("chat.viewer", { count: totalViewers })}`}
        </PeopleListHeader>
        <PeopleListDiv $collapsed={!viewersExpanded}>
          {viewers.map((viewer) => (
            <ViewerPersonBox
              key={`person-${viewer.user}`}
              popperBoundaryRef={chatterRef}
              {...viewer}
            />
          ))}
        </PeopleListDiv>
      </ChatterSubsection>
    </ChatterSection>
  );
};

export default ChatPeople;
