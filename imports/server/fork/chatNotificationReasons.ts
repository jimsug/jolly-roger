import Flags from "../../Flags";
import { commentThreadOf } from "../../lib/chatMessagePath";
import { normalizedForDingwordSearch } from "../../lib/fork/dingwordMatch";
import isReaction from "../../lib/isReaction";
import type { ChatMessageType } from "../../lib/models/ChatMessages";
import ChatMessages from "../../lib/models/ChatMessages";
import MeteorUsers from "../../lib/models/MeteorUsers";
import nodeIsPuzzle from "../../lib/nodeIsPuzzle";
import boardCommentAudience from "../boardCommentAudience";
import findDingwordRecipients from "../findDingwordRecipients";

// The fork's side of upstream's ChatNotificationHooks: who else a message
// notifies (whiteboard thread participants, the people on a commented
// puzzle's card), dingwords matched the fork's way (whole words unless the
// user opted into open matching, mutes honoured) in place of upstream's
// matches, and why each row was sent, recorded on it.

// A reaction is an emoji on someone else's message, not something said.
export const skipsChatNotifications = (chatMessage: ChatMessageType) =>
  isReaction(chatMessage);

type Reason = {
  mentioned: boolean;
  dingwords: Set<string>;
  cardPuzzle?: string;
};

// mentioned is who upstream's @-mention pass has picked so far.
export async function chatNotificationReasons(
  chatMessage: ChatMessageType,
  mentioned: Iterable<string>,
) {
  const { sender, content } = chatMessage;

  const reasons = new Map<string, Reason>();
  const reasonFor = (userId: string) => {
    let reason = reasons.get(userId);
    if (!reason) {
      reason = { mentioned: false, dingwords: new Set() };
      reasons.set(userId, reason);
    }
    return reason;
  };
  for (const userId of mentioned) {
    reasonFor(userId).mentioned = true;
  }

  // A reply in a whiteboard comment thread goes to whoever left the comment
  // and everyone who has replied so far, as long as they're still in the
  // hunt. Those rows are neither mentions nor dingwords, so muting
  // dingwords on the board clears them too.
  if (chatMessage.thread) {
    const root = await ChatMessages.findOneAsync(chatMessage.thread, {
      projection: { sender: 1 },
    });
    const earlierReplies = await ChatMessages.find(
      {
        thread: chatMessage.thread,
        timestamp: { $lte: chatMessage.timestamp },
      },
      { projection: { sender: 1, content: 1, parentId: 1 } },
    ).fetchAsync();
    const participants = new Set<string>();
    [root, ...earlierReplies.filter((m) => !isReaction(m))].forEach((m) => {
      if (m?.sender && m.sender !== sender) participants.add(m.sender);
    });
    if (participants.size > 0) {
      const stillInHunt = await MeteorUsers.find(
        { _id: { $in: [...participants] }, hunts: chatMessage.hunt },
        { projection: { _id: 1 } },
      ).mapAsync((u) => u._id);
      stillInHunt.forEach((userId) => reasonFor(userId));
    }
  }

  // Respect feature flag.
  if (sender && !(await Flags.activeAsync("disable.dingwords"))) {
    const normalizedText = normalizedForDingwordSearch(chatMessage);

    const recipients = await findDingwordRecipients({
      hunt: chatMessage.hunt,
      puzzle: chatMessage.puzzle,
      normalizedText,
      // Avoid making users ding themselves.
      exclude: [sender],
    });
    recipients.forEach((matches, userId) => {
      const reason = reasonFor(userId);
      matches.forEach((word) => reason.dingwords.add(word));
    });
  }

  // A new comment on a puzzle's card on the whiteboard goes to the people
  // on that puzzle too. Someone mentioned (or in the thread) keeps that row;
  // someone whose dingwords matched gets a board comment row that still
  // records the words. These aren't dingwords, so dingword mutes neither
  // stop nor clear them; the profile setting stops them (see
  // boardCommentAudience).
  const audience = await boardCommentAudience(chatMessage);
  audience?.users.forEach((userId) => {
    const existing = reasons.get(userId);
    if (existing && (existing.mentioned || existing.dingwords.size === 0)) {
      return;
    }
    reasonFor(userId).cardPuzzle = audience.cardPuzzle;
  });

  const thread = commentThreadOf(chatMessage);
  const mentionedPuzzles = [
    ...new Set(
      content?.children.filter(nodeIsPuzzle).map((child) => child.puzzleId),
    ),
  ];

  return {
    // Puts the fork's recipients in place of upstream's.
    replaceRecipients(usersToNotify: Set<string>) {
      usersToNotify.clear();
      reasons.forEach((_reason, userId) => usersToNotify.add(userId));
    },

    // What the fork records on each user's row besides upstream's fields
    fieldsFor(userId: string) {
      const {
        mentioned: wasMentioned,
        dingwords,
        cardPuzzle,
      } = reasonFor(userId);
      return {
        message: chatMessage._id,
        // Recorded so the toast can offer to mute the words that dinged,
        // and so a mute knows which rows it may clear
        ...(dingwords.size > 0 ? { dingwords: [...dingwords] } : {}),
        mentioned: wasMentioned,
        // The comment thread the message is in, or starts
        ...(thread ? { thread } : {}),
        // So the publication can send the linked puzzles' titles along
        ...(mentionedPuzzles.length > 0 ? { mentionedPuzzles } : {}),
        ...(cardPuzzle ? { reason: "boardComment" as const, cardPuzzle } : {}),
      };
    },
  };
}
