import type { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { faComment } from "@fortawesome/free-solid-svg-icons/faComment";
import { faMicrophone } from "@fortawesome/free-solid-svg-icons/faMicrophone";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useState } from "react";
import Dropdown from "react-bootstrap/Dropdown";
import DropdownItem from "react-bootstrap/DropdownItem";
import Toast from "react-bootstrap/Toast";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import chatMessagePath from "../../../../lib/chatMessagePath";
import chatMessagePlainText, {
  firstLine,
} from "../../../../lib/chatMessagePlainText";
import { SUPPRESS_ALL_DINGWORDS } from "../../../../lib/fork/dingwordMatch";
import isWhiteboardPuzzle from "../../../../lib/isWhiteboardPuzzle";
import type { ChatNotificationType } from "../../../../lib/models/ChatNotifications";
import ChatNotifications from "../../../../lib/models/ChatNotifications";
import type { HuntType } from "../../../../lib/models/Hunts";
import type { PuzzleType } from "../../../../lib/models/Puzzles";
import Puzzles from "../../../../lib/models/Puzzles";
import dismissChatNotifications from "../../../../methods/dismissChatNotifications";
import dismissChatNotificationsForPuzzle from "../../../../methods/dismissChatNotificationsForPuzzle";
import suppressDingwordsForPuzzle from "../../../../methods/suppressDingwordsForPuzzle";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import CalendarTime from "../../CalendarTime";
import ChatMessage from "../../ChatMessage";
import VoiceDingBody from "../../VoiceDingBody";
import {
  CappedToastBody,
  MAX_MUTE_ITEMS,
  MuteDingwordItem,
  ToastActionError,
  ToastSettings,
  ToastTimestamp,
} from "./toastChrome";

// Dismissing a chat notification, or every one from its puzzle, and the
// pending state and error of the last dismiss-all or mute.
const useChatNotificationActions = (cn: ChatNotificationType) => {
  const id = cn._id;
  const dismiss = useCallback(
    () => dismissChatNotifications.call({ chatNotificationIds: [id] }),
    [id],
  );

  // The newest notification shown for this puzzle, by the server's clock:
  // everything up to it has been seen, while a ding arriving mid-request
  // stays. (A client clock behind the server's would otherwise leave the
  // most recent toasts in place.)
  const newestSeen = useCallback(() => {
    const newest = ChatNotifications.findOne(
      { hunt: cn.hunt, puzzle: cn.puzzle },
      { sort: { createdAt: -1 } },
    );
    return newest?.createdAt ?? cn.createdAt;
  }, [cn.hunt, cn.puzzle, cn.createdAt]);

  // A dismiss or mute in flight, and the error the last one failed with
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const startAction = useCallback(() => {
    setActionPending(true);
    setActionError(undefined);
  }, []);
  const finishAction = useCallback((error?: Meteor.Error) => {
    setActionPending(false);
    setActionError(error?.message);
  }, []);

  const dismissAllForPuzzle = useCallback(() => {
    startAction();
    dismissChatNotificationsForPuzzle.call(
      {
        hunt: cn.hunt,
        puzzle: cn.puzzle,
        dismissUntil: newestSeen(),
      },
      finishAction,
    );
  }, [cn.hunt, cn.puzzle, newestSeen, startAction, finishAction]);

  return {
    dismiss,
    dismissAllForPuzzle,
    newestSeen,
    startAction,
    finishAction,
    actionPending,
    actionError,
  };
};

const chatNotificationLink = (
  cn: ChatNotificationType,
  hunt: HuntType,
  puzzle: PuzzleType,
) =>
  chatMessagePath({
    hunt: hunt._id,
    puzzle: puzzle._id,
    whiteboard: isWhiteboardPuzzle(puzzle),
    message: cn.message,
    thread: cn.thread,
  });

// A new whiteboard comment on the card of a puzzle the user is on: it reads
// as a comment on that puzzle (cardPuzzle), from its sender, with the
// comment's first line. If the card's puzzle has gone it reads as a comment
// on the whiteboard.
export const BoardCommentToast = ({
  cn,
  hunt,
  puzzle,
  cardPuzzle,
  displayNames,
}: {
  cn: ChatNotificationType;
  hunt: HuntType;
  puzzle: PuzzleType;
  cardPuzzle: PuzzleType | undefined;
  displayNames: Map<string, string>;
}) => {
  const { t } = useTranslation();
  const { dismiss, dismissAllForPuzzle, actionPending, actionError } =
    useChatNotificationActions(cn);

  const mentionedKey = (cn.mentionedPuzzles ?? []).join(",");
  const titles = useTracker(
    () =>
      new Map(
        Puzzles.find({
          _id: { $in: mentionedKey.split(",").filter(Boolean) },
        }).map((p) => [p._id, p.title]),
      ),
    [mentionedKey],
  );
  const text = firstLine(
    chatMessagePlainText(cn.content, displayNames, titles),
  );

  const messageLink = chatNotificationLink(cn, hunt, puzzle);

  return (
    <Toast onClose={dismiss}>
      <Toast.Header>
        <FontAwesomeIcon icon={faComment} className="me-2" />
        <strong className="me-auto">
          {cardPuzzle ? (
            <Trans
              i18nKey="notification.boardComment.title"
              t={t}
              defaults="Comment on <puzzleLink />"
              components={{
                puzzleLink: (
                  <Link to={messageLink} onClick={dismiss}>
                    {cardPuzzle.title}
                  </Link>
                ),
              }}
            />
          ) : (
            <Link to={messageLink} onClick={dismiss}>
              {t(
                "notification.boardComment.titleUnknown",
                "Comment on the whiteboard",
              )}
            </Link>
          )}
        </strong>
        <ToastTimestamp>
          <CalendarTime date={cn.createdAt} />
        </ToastTimestamp>
        <ToastSettings id={`chat-settings-${cn._id}`}>
          <DropdownItem disabled={actionPending} onClick={dismissAllForPuzzle}>
            {t(
              "notification.boardComment.dismissAll",
              "Dismiss all from the whiteboard",
            )}
          </DropdownItem>
          <DropdownItem as={Link} to="/users/me">
            {t("notification.boardComment.settings", "Board comment settings")}
          </DropdownItem>
        </ToastSettings>
      </Toast.Header>
      <CappedToastBody>
        <ToastActionError error={actionError} />
        <Trans
          i18nKey="notification.boardComment.body"
          t={t}
          defaults="<sender />: <text />"
          components={{
            sender: <strong>{displayNames.get(cn.sender) ?? "???"}</strong>,
            text: <span>{text}</span>,
          }}
        />
      </CappedToastBody>
    </Toast>
  );
};

// A chat message that dinged the user
export const ChatDingToast = ({
  cn,
  hunt,
  puzzle,
  displayNames,
  selfUserId,
  roles,
}: {
  cn: ChatNotificationType;
  hunt: HuntType;
  puzzle: PuzzleType;
  displayNames: Map<string, string>;
  selfUserId: string;
  roles: string[];
}) => {
  const { t } = useTranslation();
  const {
    dismiss,
    dismissAllForPuzzle,
    newestSeen,
    startAction,
    finishAction,
    actionPending,
    actionError,
  } = useChatNotificationActions(cn);

  const user = useMeteorUser();
  const suppressed = user.suppressedDingwords?.[cn.hunt]?.[cn.puzzle] ?? [];
  const allMuted = suppressed.includes(SUPPRESS_ALL_DINGWORDS);
  const muteableWords = (cn.dingwords ?? [])
    .filter((word) => !suppressed.includes(word))
    .slice(0, MAX_MUTE_ITEMS);

  const muteForPuzzle = useCallback(
    (dingword?: string) => {
      startAction();
      suppressDingwordsForPuzzle.call(
        {
          hunt: cn.hunt,
          puzzle: cn.puzzle,
          // A present-but-undefined key fails the server's check()
          ...(dingword === undefined ? {} : { dingword }),
          dismissUntil: newestSeen(),
        },
        finishAction,
      );
    },
    [cn.hunt, cn.puzzle, newestSeen, startAction, finishAction],
  );
  const muteAllForPuzzle = useCallback(() => {
    muteForPuzzle();
  }, [muteForPuzzle]);

  const messageLink = chatNotificationLink(cn, hunt, puzzle);

  return (
    <Toast onClose={dismiss}>
      <Toast.Header>
        <FontAwesomeIcon
          icon={cn.reason === "voice" ? faMicrophone : faComment}
          className="me-2"
        />
        <strong className="me-auto">
          <Link to={messageLink} onClick={dismiss}>
            {puzzle.title}
          </Link>
        </strong>
        <ToastTimestamp>
          <CalendarTime date={cn.createdAt} />
        </ToastTimestamp>
        <ToastSettings id={`chat-settings-${cn._id}`}>
          <DropdownItem disabled={actionPending} onClick={dismissAllForPuzzle}>
            {t(
              "notification.chat.dismissAllForPuzzle",
              "Dismiss all for this puzzle",
            )}
          </DropdownItem>
          <DropdownItem as={Link} to="/users/me">
            {t("notification.chat.editDingwords", "Edit dingwords")}
          </DropdownItem>
          {!allMuted && (
            <>
              <Dropdown.Divider />
              <DropdownItem disabled={actionPending} onClick={muteAllForPuzzle}>
                <Trans
                  i18nKey="notification.chat.muteAllForPuzzle"
                  t={t}
                  defaults="Mute <strong>all</strong> dingwords for this puzzle"
                  components={{ strong: <strong /> }}
                />
              </DropdownItem>
              {muteableWords.map((word) => (
                <MuteDingwordItem
                  key={word}
                  word={word}
                  disabled={actionPending}
                  onMute={muteForPuzzle}
                />
              ))}
            </>
          )}
        </ToastSettings>
      </Toast.Header>
      <CappedToastBody>
        <ToastActionError error={actionError} />
        {cn.reason === "voice" ? (
          <VoiceDingBody cn={cn} displayNames={displayNames} />
        ) : (
          <div>
            <ChatMessage
              message={cn.content}
              displayNames={displayNames}
              selfUserId={selfUserId}
              roles={roles}
            />
          </div>
        )}
      </CappedToastBody>
    </Toast>
  );
};

type ChatNotificationProps = {
  cn: ChatNotificationType;
  hunt: HuntType;
  puzzle: PuzzleType;
  displayNames: Map<string, string>;
  selfUserId: string;
  roles: string[];
};

// The fork's toast for a chat notification, picked by why it was sent
const ForkChatNotification = (props: ChatNotificationProps) => {
  const { cn, hunt, puzzle, displayNames } = props;
  // The puzzle whose card a board comment is on, if it's still there
  const cardPuzzle = useTracker(
    () => (cn.cardPuzzle ? Puzzles.findOne(cn.cardPuzzle) : undefined),
    [cn.cardPuzzle],
  );

  switch (cn.reason) {
    case "boardComment":
      return (
        <BoardCommentToast
          cn={cn}
          hunt={hunt}
          puzzle={puzzle}
          cardPuzzle={cardPuzzle}
          displayNames={displayNames}
        />
      );
    // A voice ding is a chat ding with a VoiceDingBody
    case "voice":
    case undefined:
      return <ChatDingToast {...props} />;
    default:
      cn.reason satisfies never;
      return null;
  }
};

// Upstream's ChatNotificationMessage shows this in place of its own toast.
// Returning undefined would hand a notification back to upstream's.
export const renderForkChatNotification = (
  props: ChatNotificationProps,
): React.JSX.Element | undefined => <ForkChatNotification {...props} />;
