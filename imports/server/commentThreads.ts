import { Meteor } from "meteor/meteor";
import { userMayWritePuzzlesForHunt } from "../lib/fork/permissions";
import isReaction from "../lib/isReaction";
import ChatMessages from "../lib/models/ChatMessages";
import ChatNotifications from "../lib/models/ChatNotifications";
import assertMayCommentInChat from "./boardChatAccess";
import withLock from "./withLock";

// A board's comment threads in chat: who may reply in one, resolve it, or
// take it all back. Used by chat's own methods and by the board service.

// A reply (or reaction) that joins a comment thread adds to the board, so it
// needs a hunt that can still be commented on, as a new comment does. A
// resolved thread would otherwise reopen where nobody can resolve it again.
export async function assertMayReplyInThread(
  userId: string,
  puzzleId: string,
  parentId: string,
) {
  const parent = await ChatMessages.findOneAsync(parentId, {
    projection: { puzzle: 1, comment: 1, thread: 1 },
  });
  if (parent?.puzzle === puzzleId && (parent.comment || parent.thread)) {
    await assertMayCommentInChat(userId, puzzleId);
  }
}

async function rootCommentForWrite(userId: string, messageId: string) {
  const message = await ChatMessages.findOneAsync(messageId);
  if (!message?.comment) {
    throw new Meteor.Error(404, "Unknown comment");
  }
  const { hunt, user } = await assertMayCommentInChat(userId, message.puzzle);
  return { message, hunt, user };
}

export async function setCommentResolved(
  userId: string,
  messageId: string,
  resolved: boolean,
) {
  await rootCommentForWrite(userId, messageId);
  if (!resolved) {
    await ChatMessages.updateAsync(messageId, {
      $unset: { "comment.resolvedAt": 1, "comment.resolvedBy": 1 },
    });
    return;
  }

  // Resolving twice keeps the first resolution.
  await ChatMessages.updateAsync(
    { _id: messageId, "comment.resolvedAt": { $exists: false } },
    {
      $set: {
        "comment.resolvedAt": new Date(),
        "comment.resolvedBy": userId,
      },
    },
  );
}

// Authors can take back a comment until someone else replies to it. Operators
// can always delete one. The whole thread goes with it. Replies are written
// under the thread's lock (see sendChatMessageWithThreads), so one can't land
// between the check for replies and the delete.
export async function deleteComment(userId: string, messageId: string) {
  const { message, hunt, user } = await rootCommentForWrite(userId, messageId);
  await withLock(`chat-message:${messageId}:thread`, async () => {
    if (!userMayWritePuzzlesForHunt(user, hunt)) {
      if (message.sender !== userId) {
        throw new Meteor.Error(403, "Only its author can delete a comment");
      }
      const othersReplies = await ChatMessages.find({
        thread: messageId,
        sender: { $ne: userId },
      }).fetchAsync();
      if (othersReplies.some((reply) => !isReaction(reply))) {
        throw new Meteor.Error(
          403,
          "Someone has replied, so only an operator can delete this comment",
        );
      }
    }

    await ChatMessages.destroyAsync({
      $or: [{ _id: messageId }, { thread: messageId }],
    });
    await ChatNotifications.destroyAsync({ thread: messageId });
  });
}
