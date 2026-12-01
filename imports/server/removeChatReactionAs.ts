import { Meteor } from "meteor/meteor";
import isReaction from "../lib/isReaction";
import ChatMessages from "../lib/models/ChatMessages";

// Takes back one of userId's reactions, for the method and for the board
// service acting on someone's behalf.
export default async function removeChatReactionAs(
  userId: string,
  messageId: string,
) {
  // Only the sender may remove a reaction; looking the message up by sender
  // means someone else's message answers the same as an unknown id
  const message = await ChatMessages.findOneAsync(
    { _id: messageId, sender: userId },
    { projection: { content: 1, parentId: 1 } },
  );
  if (!message) {
    throw new Meteor.Error(404, "Unknown message");
  }
  if (!isReaction(message)) {
    throw new Meteor.Error(400, "Only reactions can be removed");
  }

  // A hard delete, not destroyAsync: taking a reaction back undoes a click,
  // so there's nothing worth keeping to undelete, and soft-deleted rows
  // would pile up with every toggle.
  await ChatMessages.removeAsync(messageId);
}
