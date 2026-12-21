import { useTracker } from "meteor/react-meteor-data";
import { faComment } from "@fortawesome/free-solid-svg-icons/faComment";
import { faFaceSmile } from "@fortawesome/free-solid-svg-icons/faFaceSmile";
import { faLocationCrosshairs } from "@fortawesome/free-solid-svg-icons/faLocationCrosshairs";
import { faPencil } from "@fortawesome/free-solid-svg-icons/faPencil";
import { faReplyAll } from "@fortawesome/free-solid-svg-icons/faReplyAll";
import { faThumbtack } from "@fortawesome/free-solid-svg-icons/faThumbtack";
import { faTrash } from "@fortawesome/free-solid-svg-icons/faTrash";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useContext, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import setChatMessagePin from "../../../../methods/setChatMessagePin";
import BoardFocusContext from "../../board/BoardFocusContext";
import describeCommentTarget from "../../board/describeCommentTarget";
import ChatMessageReactions from "../../ChatMessageReactions";
import InlineChatEditor from "../../InlineChatEditor";
import ReplyThreadPopover from "../../ReplyThreadPopover";
import type { ForkChatMessage } from "./ForkChatContext";
import {
  NO_REACTIONS,
  PinnedPaneContext,
  useForkChat,
  useForkChatSelector,
} from "./ForkChatContext";

const PADDING = 8;

// The react/reply/pin pill, shown while the message is hovered
const ChatMessageActions = styled.div`
  position: absolute;
  top: 0;
  right: ${PADDING}px;
  display: flex;
  opacity: 0;
  z-index: 10;
  transition: opacity 0.2s ease-in-out;

  div:hover > &,
  div:focus-within > & {
    opacity: 1;
  }
`;

const SplitPill = styled.div`
  display: inline-flex;
  align-items: stretch;
  background-color: ${({ theme }) => theme.colors.fancyEditorBackground};
  border-radius: 10px;
  overflow: hidden;
  margin: 2px 0;
`;

const PillSection = styled.button`
  padding: 2px 7px;
  display: flex;
  align-items: center;
  border: none;
  background: none;
  color: ${({ theme }) => theme.colors.replyButtonText};
  cursor: pointer;

  &:not(:last-child) {
    border-right: 1px solid ${({ theme }) => theme.colors.border};
  }

  &:hover {
    color: ${({ theme }) => theme.colors.hoverReplyButtonText};
    background-color: ${({ theme }) => theme.colors.chatActionHoverBackground};
  }
`;

const ChatMessageSender = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
`;

// Under a whiteboard comment: what it's on, and a way to find it.
const CommentNote = styled.div`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const CommentNoteLink = styled(Button)`
  padding: 0;
  font-size: inherit;
  vertical-align: baseline;
`;

// What the fork adds to one of upstream's chat history rows: the hover pill
// (react, show on board, reply, pin, edit, delete) in place of upstream's
// edit and delete buttons, the reply and pin marks by the sender, the fork's
// own editor, and under the message its comment note, reactions and any
// action that failed. Without the fork's chat state (a row rendered on its
// own), it adds nothing and the row is upstream's.
export default function useForkChatMessageExtras({
  message,
  selfUserId,
  displayNames,
  roles,
  isEditing,
  onEdit,
  onCancelEdit,
}: {
  message: ForkChatMessage;
  selfUserId: string;
  displayNames: Map<string, string>;
  roles: string[];
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
}) {
  const { t } = useTranslation();
  const chat = useForkChat();
  const inPinnedPane = useContext(PinnedPaneContext);
  const messageId = message._id;

  const reactions = useForkChatSelector(
    (s) => s.reactionsByParent.get(messageId) ?? NO_REACTIONS,
  );
  const isReplyTarget = useForkChatSelector(
    (s) => !inPinnedPane && s.replyingTo === messageId,
  );
  const isPulsing = useForkChatSelector(
    (s) => !inPinnedPane && s.pulsingMessageId === messageId,
  );
  const othersReplied = useForkChatSelector((s) =>
    s.commentsWithOthersReplies.has(messageId),
  );

  // On the whiteboard, comments and their replies can be found on the
  // board.
  const boardFocus = useContext(BoardFocusContext);
  const commentThread = message.comment ? message._id : message.thread;
  const cardPuzzle = message.comment?.puzzle;
  const isComment = !!message.comment;
  const commentTarget = useTracker(
    () =>
      boardFocus && isComment
        ? describeCommentTarget(cardPuzzle, t)
        : undefined,
    [boardFocus, isComment, cardPuzzle, t],
  );
  const showOnBoard = useCallback(() => {
    if (commentThread) {
      boardFocus?.focusComment(commentThread);
    }
  }, [boardFocus, commentThread]);

  const messageElements = chat?.messageElements;
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      if (!messageElements || inPinnedPane) return;
      if (el) {
        messageElements.set(messageId, el);
      } else {
        messageElements.delete(messageId);
      }
    },
    [messageElements, inPinnedPane, messageId],
  );

  const [showPicker, setShowPicker] = useState(false);
  const pickerTargetRef = useRef<HTMLButtonElement>(null);
  const togglePicker = useCallback(() => setShowPicker((s) => !s), []);
  const hidePicker = useCallback(() => setShowPicker(false), []);

  // A react, unreact or pin that failed, shown under the message
  const [actionError, setActionError] = useState<string>();
  const showActionError = useCallback((error: unknown) => {
    setActionError(error instanceof Error ? error.message : String(error));
  }, []);
  const clearActionError = useCallback(() => setActionError(undefined), []);

  const [pinning, setPinning] = useState(false);
  const togglePin = useCallback(() => {
    setPinning(true);
    void (async () => {
      try {
        await setChatMessagePin.callPromise({
          messageId,
          pinned: !message.pinTs,
        });
      } catch (error) {
        showActionError(error);
      } finally {
        setPinning(false);
      }
    })();
  }, [messageId, message.pinTs, showActionError]);

  const reply = useCallback(() => chat?.reply(messageId), [chat, messageId]);
  const askToDelete = useCallback(
    () => chat?.requestDelete(message),
    [chat, message],
  );

  if (!chat) {
    return {
      ref: undefined,
      attrs: {},
      replacesActions: false,
      actions: undefined,
      sender: undefined,
      editor: undefined,
      afterBody: undefined,
    };
  }

  // Its sender deleted it: it stays only to keep replies in context
  const isDeleted = !message.content;
  const isPinned = !!message.pinTs;
  const isOwn = message.sender !== undefined && message.sender === selfUserId;
  const canEdit = isOwn && !inPinnedPane;
  const canDelete =
    isOwn && !inPinnedPane && !isDeleted && !(isComment && othersReplied);
  const senderDisplayName =
    message.sender !== undefined
      ? (displayNames.get(message.sender) ?? "???")
      : "jolly-roger";

  const attrs = {
    "data-jr-pinned": isPinned || undefined,
    "data-jr-reply-target": isReplyTarget || undefined,
    "data-jr-pulsing": isPulsing || undefined,
  };

  const actions =
    !isDeleted && !isEditing ? (
      <ChatMessageActions>
        <SplitPill>
          <PillSection
            type="button"
            ref={pickerTargetRef}
            title={t("chat.react", "React")}
            onClick={togglePicker}
          >
            <FontAwesomeIcon icon={faFaceSmile} />
          </PillSection>
          {boardFocus && commentThread && (
            <PillSection
              type="button"
              title={t("whiteboard.chat.showOnBoard", "Show on board")}
              onClick={showOnBoard}
            >
              <FontAwesomeIcon icon={faLocationCrosshairs} />
            </PillSection>
          )}
          <PillSection
            type="button"
            title={t("chat.reply", "Reply")}
            onClick={reply}
          >
            <FontAwesomeIcon icon={faReplyAll} />
          </PillSection>
          <PillSection
            type="button"
            title={
              message.pinTs
                ? t("chat.unpin", "Remove pin")
                : t("chat.pin", "Pin")
            }
            disabled={pinning}
            onClick={togglePin}
          >
            <FontAwesomeIcon icon={faThumbtack} />
          </PillSection>
          {canEdit && (
            <PillSection
              type="button"
              title={t("chat.actions.edit", "Edit message")}
              onClick={onEdit}
            >
              <FontAwesomeIcon icon={faPencil} />
            </PillSection>
          )}
          {canDelete && (
            <PillSection
              type="button"
              title={t("chat.actions.delete", "Delete message")}
              onClick={askToDelete}
            >
              <FontAwesomeIcon icon={faTrash} />
            </PillSection>
          )}
        </SplitPill>
      </ChatMessageActions>
    ) : undefined;

  // A reply shows the thread it's in, and a pin is marked, by the sender
  // even where upstream would leave the sender out
  const sender =
    message.parentId || isPinned ? (
      <ChatMessageSender>
        {message.parentId && (
          <ReplyThreadPopover
            parentId={message.parentId}
            displayNames={displayNames}
            selfUserId={selfUserId}
            roles={roles}
            scrollToMessage={chat.scrollToMessage}
          />
        )}
        {isPinned && (
          <span title={t("chat.pinned", "Pinned")}>
            <FontAwesomeIcon icon={faThumbtack} />
          </span>
        )}
        <strong>{senderDisplayName}</strong>
      </ChatMessageSender>
    ) : undefined;

  const editor =
    isEditing && message.content ? (
      <InlineChatEditor
        message={{ ...message, content: message.content }}
        onDone={onCancelEdit}
      />
    ) : undefined;

  const afterBody = (
    <>
      {boardFocus && message.comment && (
        <CommentNote>
          <FontAwesomeIcon icon={faComment} />{" "}
          {t("whiteboard.chat.commentOn", "Comment on {{target}}", {
            target: commentTarget,
            // The target lands in a text node, so escaping would only show
            // entities; this goes once both i18n inits switch escapeValue off
            interpolation: { escapeValue: false },
          })}
          {message.comment.resolvedAt
            ? ` ${t("whiteboard.comments.resolvedMark", "(resolved)")}`
            : ""}{" "}
          {/* Kept together, so a wrap doesn't strand the dot */}
          <span className="text-nowrap">
            ·{" "}
            <CommentNoteLink variant="link" onClick={showOnBoard}>
              {t("whiteboard.chat.showOnBoard", "Show on board")}
            </CommentNoteLink>
          </span>
        </CommentNote>
      )}
      {!isDeleted && (
        <ChatMessageReactions
          messageId={messageId}
          puzzleId={message.puzzle}
          reactions={reactions}
          displayNames={displayNames}
          selfUserId={selfUserId}
          pickerTarget={pickerTargetRef}
          showPicker={showPicker}
          onHidePicker={hidePicker}
          onError={showActionError}
        />
      )}
      {actionError && (
        <Alert variant="danger" dismissible onClose={clearActionError}>
          {actionError}
        </Alert>
      )}
    </>
  );

  return {
    ref,
    attrs,
    // The pill takes the place of upstream's edit and delete buttons
    replacesActions: true,
    actions,
    sender,
    editor,
    afterBody,
  } satisfies {
    ref: React.Ref<HTMLDivElement> | undefined;
    attrs: Record<string, true | undefined>;
    replacesActions: boolean;
    actions: React.ReactNode;
    sender: React.ReactNode;
    editor: React.ReactNode;
    afterBody: React.ReactNode;
  };
}
