import { useTracker } from "meteor/react-meteor-data";
import { faReply } from "@fortawesome/free-solid-svg-icons/faReply";
import { faTimes } from "@fortawesome/free-solid-svg-icons/faTimes";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import ChatMessages from "../../../../lib/models/ChatMessages";
import Puzzles from "../../../../lib/models/Puzzles";
import type { FancyEditorHandle } from "../../FancyEditor";
import { useForkChat, useForkChatSelector } from "./ForkChatContext";

const ReplyingTo = styled.div`
  background-color: ${({ theme }) => theme.colors.replyingToBackground};
  padding: 4px;
  margin-bottom: 4px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  font-size: 0.8rem;
`;

const ReplyingToTarget = styled.button`
  flex: 1;
  text-align: left;
  border: none;
  background: none;
  padding: 0;
  color: inherit;
  cursor: pointer;
`;

const ReplyingToCancel = styled.button`
  border: none;
  background: none;
  padding: 0 4px;
  color: inherit;
  cursor: pointer;
`;

const NO_PUZZLES: never[] = [];

// What the fork adds to upstream's chat input: the bar naming the message a
// reply goes to, the parent it's sent with, and the hunt's puzzles for the
// editor's !-completion.
export default function useForkChatInput({
  fancyEditorRef,
}: {
  fancyEditorRef: React.RefObject<FancyEditorHandle | null>;
}) {
  const { t } = useTranslation();
  const chat = useForkChat();
  const huntId = chat?.huntId;
  const replyingTo = useForkChatSelector((s) => s.replyingTo);
  const displayNames = useForkChatSelector((s) => s.displayNames);

  useEffect(
    () => chat?.registerInput(() => fancyEditorRef.current?.focus()),
    [chat, fancyEditorRef],
  );

  const puzzles = useTracker(
    () =>
      huntId
        ? Puzzles.find({ hunt: huntId, kind: { $ne: "whiteboard" } }).fetch()
        : NO_PUZZLES,
    [huntId],
  );

  const replyTargetName = useTracker(() => {
    if (!replyingTo) {
      return undefined;
    }
    const parent = ChatMessages.findOne(replyingTo);
    if (!parent) {
      return undefined;
    }
    return parent.sender
      ? (displayNames.get(parent.sender) ?? "???")
      : "jolly-roger";
  }, [replyingTo, displayNames]);
  // A reply is only sent as one while its target is here to be shown; a
  // parent that has gone would be rejected and the message lost
  const parentId = replyTargetName === undefined ? undefined : replyingTo;

  const scrollToReplyTarget = useCallback(() => {
    if (replyingTo) {
      chat?.scrollToMessage(replyingTo);
    }
  }, [chat, replyingTo]);
  const onSent = useCallback(() => chat?.cancelReply(), [chat]);

  const replyBar =
    parentId && chat ? (
      <ReplyingTo>
        <ReplyingToTarget type="button" onClick={scrollToReplyTarget}>
          <FontAwesomeIcon icon={faReply} />{" "}
          {t("chat.replyingTo", "Replying to {{name}}", {
            name: replyTargetName,
            // The name lands in a text node, so escaping would only show
            // entities; this goes once both i18n inits switch escapeValue
            // off
            interpolation: { escapeValue: false },
          })}
        </ReplyingToTarget>
        <ReplyingToCancel
          type="button"
          title={t("chat.cancelReply", "Cancel reply")}
          onClick={chat.cancelReply}
        >
          <FontAwesomeIcon icon={faTimes} />
        </ReplyingToCancel>
      </ReplyingTo>
    ) : null;

  return {
    puzzles,
    replyBar,
    sendArgs: parentId ? { parentId } : {},
    onSent,
  };
}
