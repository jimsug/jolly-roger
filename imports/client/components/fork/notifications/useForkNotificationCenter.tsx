import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { cloneElement, useCallback } from "react";
import { useLocation } from "react-router";
import { notifiesOfGuessesByDefault } from "../../../../lib/fork/permissions";
import type { ChatNotificationType } from "../../../../lib/models/ChatNotifications";
import type { HuntType } from "../../../../lib/models/Hunts";
import PuzzleNotifications from "../../../../lib/models/PuzzleNotifications";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import puzzleNotificationsForSelf from "../../../../lib/publications/puzzleNotificationsForSelf";
import type partitionChatNotifications from "../../../chatNotificationGroups";
import {
  useGuessQueueNotifications,
  useOperatorActionsHidden,
} from "../../../hooks/persisted-state";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";
import useVoiceDingOsNotifications from "../../../voice/useVoiceDingOsNotifications";
import VoiceDingwordsNudge from "../../VoiceDingwordsNudge";
import PuzzleNotificationToast from "./PuzzleNotificationToast";

// The fork's additions to upstream's NotificationCenter as a whole: puzzle
// notifications (new puzzles, tag dings), voice dings as OS notifications,
// the voice dingwords nudge, who gets guess alerts, and the order of the
// stack.
// Upstream folds dingword matches into one digest toast per puzzle. The
// fork's toasts carry its mutes, thread replies and voice and board-comment
// reasons, so each notification keeps a toast of its own; the digest could
// later group on the dingwords, mentioned and reason fields instead.
export const forkChatToasts = (
  notifications: ChatNotificationType[],
): ReturnType<typeof partitionChatNotifications> => ({
  mentions: notifications,
  dingwordGroups: [],
});

const useForkNotificationCenter = (disableDingwords: boolean) => {
  useVoiceDingOsNotifications();
  // The hunt whose pages these are, for the voice dingwords nudge
  const nudgeHuntId = /^\/hunts\/([^/]+)/.exec(useLocation().pathname)?.[1];

  const loading = useTypedSubscribe(
    disableDingwords ? undefined : puzzleNotificationsForSelf,
  );
  const puzzleNotifications = useTracker(
    () =>
      disableDingwords
        ? []
        : PuzzleNotifications.find({}, { sort: { createdAt: 1 } }).fetch(),
    [disableDingwords],
  );

  // Solver view hides guess alerts. Otherwise follow the hunt's queue if you
  // chose to, or by default if an assigned role lets you operate it: the
  // hunt's default roles don't send every member every guess. Upstream has
  // already kept to hunts you chose or may operate, which this narrows.
  const [operatorActionsHidden] = useOperatorActionsHidden();
  const [guessQueueNotifications] = useGuessQueueNotifications();
  const user = useMeteorUser();
  const showsGuessAlerts = useCallback(
    (hunt: HuntType) =>
      !operatorActionsHidden[hunt._id] &&
      (guessQueueNotifications[hunt._id] ??
        notifiesOfGuessesByDefault(user, hunt)),
    [operatorActionsHidden, guessQueueNotifications, user],
  );

  // Upstream's toasts with the fork's added, in the order they stack
  const arrange = (
    messages: React.JSX.Element[],
    {
      hunts,
      puzzles,
    }: { hunts: Map<string, HuntType>; puzzles: Map<string, PuzzleType> },
  ) => {
    const toasts = [...messages];
    puzzleNotifications.forEach((pn) => {
      const hunt = hunts.get(pn.hunt);
      const puzzle = puzzles.get(pn.puzzle);
      if (!hunt || !puzzle) return;
      toasts.push(
        <PuzzleNotificationToast
          key={pn._id}
          pn={pn}
          hunt={hunt}
          puzzle={puzzle}
        />,
      );
    });
    // Last in line, so below everything else in the stack
    if (nudgeHuntId) {
      toasts.unshift(
        <VoiceDingwordsNudge
          key={`voiceNudge-${nudgeHuntId}`}
          huntId={nudgeHuntId}
        />,
      );
    }
    // Reversed, so the kinds pushed last (puzzle, bookmark and chat
    // notifications) sit at the top of this bottom-anchored stack: new toasts
    // land above the guess and setup toasts rather than moving them, and
    // within each kind the newest comes first. Upstream's reload notice has
    // no key, which React warns about in a list.
    return toasts
      .map((toast, i) =>
        toast.key === null ? cloneElement(toast, { key: `toast-${i}` }) : toast,
      )
      .toReversed();
  };

  return { loading, showsGuessAlerts, arrange };
};

export default useForkNotificationCenter;
