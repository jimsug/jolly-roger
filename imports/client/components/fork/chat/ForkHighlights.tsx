import type { Meteor } from "meteor/meteor";
import { useCallback, useMemo } from "react";
import { listAllRolesForHunt } from "../../../../lib/permission_stubs";
import HighlightsPanel from "../../HighlightsPanel";
import { useForkChat, useForkChatSelector } from "./ForkChatContext";

// Replies to the user, mentions, pins and system messages, under the input
const ForkHighlights = ({
  displayNames,
  selfUser,
}: {
  displayNames: Map<string, string>;
  selfUser: Meteor.User;
}) => {
  const chat = useForkChat();
  const huntId = chat?.huntId;
  const messages = useForkChatSelector((s) => s.messages);
  const roles = useMemo(
    () => (huntId ? listAllRolesForHunt(selfUser, { _id: huntId }) : []),
    [selfUser, huntId],
  );
  const scrollToMessage = useCallback(
    (messageId: string) => {
      chat?.scrollToMessage(messageId);
    },
    [chat],
  );
  if (!chat) {
    return null;
  }
  return (
    <HighlightsPanel
      chatMessages={messages}
      displayNames={displayNames}
      selfUserId={selfUser._id}
      roles={roles}
      scrollToMessage={scrollToMessage}
    />
  );
};

export default ForkHighlights;
