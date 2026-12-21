import type { Meteor } from "meteor/meteor";
import type React from "react";
import { useMemo } from "react";
import { listAllRolesForHunt } from "../../../../lib/permission_stubs";
import PinnedMessagePane from "../../PinnedMessagePane";
import type { ForkChatMessage } from "./ForkChatContext";
import {
  PinnedPaneContext,
  useForkChat,
  useForkChatSelector,
} from "./ForkChatContext";

type RowProps = {
  message: ForkChatMessage;
  displayNames: Map<string, string>;
  isSystemMessage: boolean;
  isHighlighted: boolean;
  suppressSender: boolean;
  selfUserId: string;
  roles: string[];
  users: Meteor.User[];
};

// The newest pin, kept above the history, drawn by the history's own row
// component
const ForkPinnedMessage = ({
  Message,
  displayNames,
  selfUser,
  users,
}: {
  Message: React.ComponentType<RowProps>;
  displayNames: Map<string, string>;
  selfUser: Meteor.User;
  users: Meteor.User[];
}) => {
  const huntId = useForkChat()?.huntId;
  const pinnedMessage = useForkChatSelector((s) => s.pinnedMessage);
  const roles = useMemo(
    () => (huntId ? listAllRolesForHunt(selfUser, { _id: huntId }) : []),
    [selfUser, huntId],
  );
  return (
    <PinnedMessagePane messageId={pinnedMessage?._id}>
      {pinnedMessage && (
        <PinnedPaneContext value>
          <Message
            key={pinnedMessage._id}
            message={pinnedMessage}
            displayNames={displayNames}
            isSystemMessage={pinnedMessage.sender === undefined}
            isHighlighted={false}
            suppressSender={false}
            selfUserId={selfUser._id}
            roles={roles}
            users={users}
          />
        </PinnedPaneContext>
      )}
    </PinnedMessagePane>
  );
};

export default ForkPinnedMessage;
