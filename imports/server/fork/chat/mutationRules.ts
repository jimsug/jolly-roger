import { Meteor } from "meteor/meteor";
import isReaction from "../../../lib/isReaction";
import type {
  ChatMessageContentType,
  ChatMessageType,
} from "../../../lib/models/ChatMessages";
import ChatMessages from "../../../lib/models/ChatMessages";
import ChatNotifications from "../../../lib/models/ChatNotifications";
import nodeIsText from "../../../lib/nodeIsText";
import assertMayCommentInChat from "../../boardChatAccess";
import {
  assertPuzzleLinksInHunt,
  assertStoredChatImages,
} from "../../chatMessageContent";
import { assertHuntMember } from "./sendChatMessageWithThreads";

// The fork's rules for editing (content given) or deleting (no content) a chat
// message, on top of upstream's in mutateChatMessageInternal, which has
// already checked that the message is the caller's and not deleted.
export async function checkMutation({
  message,
  content,
}: {
  // Already checked to be the sender's own
  message: ChatMessageType;
  content?: ChatMessageContentType;
}) {
  const userId = message.sender;
  if (!userId) {
    throw new Meteor.Error(403, "You can only edit your own messages");
  }
  if (isReaction(message)) {
    throw new Meteor.Error(
      400,
      content
        ? "A reaction can't be edited"
        : "A reaction is taken back, not deleted",
    );
  }
  // A board comment goes with its whole thread, by the thread's rules (see
  // deleteChatComment)
  if (!content && message.comment) {
    throw new Meteor.Error(400, "A comment is deleted with its thread");
  }
  await assertHuntMember(userId, message.hunt);
  // A comment or a reply in a comment thread is part of the board, so it
  // needs a board that can still be commented on, as a new reply does
  if (message.comment || message.thread) {
    await assertMayCommentInChat(userId, message.puzzle);
  }
  if (!content) {
    return;
  }

  const empty = content.children.every(
    (child) => nodeIsText(child) && child.text.trim() === "",
  );
  if (empty) {
    throw new Meteor.Error(400, "A message can't be edited to nothing");
  }
  // A reply that became only an emoji would turn into a reaction and vanish
  // from the history
  if (message.parentId && isReaction({ content, parentId: message.parentId })) {
    throw new Meteor.Error(400, "A reply can't be edited into a reaction");
  }
  await assertPuzzleLinksInHunt(content, message.hunt);
  await assertStoredChatImages(content, message.hunt, message.content);
}

// After an edit, records when. After a delete, takes away what hangs off the
// message: its pin, its reactions and every notification about it. Edits
// don't run the chat message hooks (see mutateChatMessageInternal), so
// nothing notifies again.
export async function afterMutation({
  message,
  content,
}: {
  message: ChatMessageType;
  content?: ChatMessageContentType;
}) {
  if (content) {
    await ChatMessages.updateAsync(message._id, {
      $set: { editedAt: new Date() },
    });
    return;
  }

  await ChatMessages.updateAsync(
    { _id: message._id, pinTs: { $exists: true } },
    { $unset: { pinTs: 1 } },
  );

  // Reactions are shown on the message, so they go with it. Hard deletes, as
  // when a reaction is taken back. The puzzle is in the selector so the
  // { deleted, puzzle } index serves the lookup.
  const reactions = (
    await ChatMessages.find(
      { puzzle: message.puzzle, parentId: message._id },
      { projection: { content: 1, parentId: 1 } },
    ).fetchAsync()
  ).filter((reply) => isReaction(reply));
  if (reactions.length > 0) {
    await ChatMessages.removeAsync({
      _id: { $in: reactions.map((reaction) => reaction._id) },
    });
  }

  // Every notification about the message goes (dingwords, mentions, thread
  // replies). Hard deletes, since each holds a copy of the content. Rows from
  // before notifications named their message are matched the way they were
  // written. The hunt is in the selector so the { hunt } index serves the
  // lookup.
  await ChatNotifications.removeAsync({
    hunt: message.hunt,
    $or: [
      { message: message._id },
      {
        message: { $exists: false },
        puzzle: message.puzzle,
        sender: message.sender,
        timestamp: message.timestamp,
      },
    ],
  });
}
