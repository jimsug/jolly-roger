import isReaction from "../../../lib/isReaction";
import type { ChatMessageContentType } from "../../../lib/models/ChatMessages";
import ChatMessages from "../../../lib/models/ChatMessages";
import { assertStoredChatImages } from "../../chatMessageContent";
import { assertMayReplyInThread } from "../../commentThreads";

// "/pin <message>" pins the message as it is sent; a bare "/pin" or "/unpin"
// clears every pin on the puzzle instead of sending anything.
const PIN_PREFIX = /^\s*\/pin\s+/i;
const CLEAR_PINS_COMMAND = /^\s*\/(?:un)?pin\s*$/i;

// The fork's part of upstream's sendChatMessage method, once upstream has
// checked the message and that the sender is in the hunt: its images must be
// ones uploaded for the hunt, a reply must be allowed in its thread, and the
// pin commands are handled (stripping "/pin " from the content). Returns the
// fork's fields to send the message with, or undefined when there's nothing
// to send.
export default async function prepareChatMessage({
  userId,
  puzzle,
  content,
  parentId,
}: {
  userId: string;
  puzzle: { _id: string; hunt: string };
  content: ChatMessageContentType;
  parentId: string | undefined;
}): Promise<{ pinTs?: Date; parentId?: string } | undefined> {
  await assertStoredChatImages(content, puzzle.hunt);

  // A new board comment starts on the board (see boardComments.ts); here
  // only replies join a thread
  if (parentId !== undefined) {
    await assertMayReplyInThread(userId, puzzle._id, parentId);
  }

  let pinTs: Date | undefined;
  const firstChild = content.children[0];
  if (firstChild && "text" in firstChild) {
    if (
      content.children.length === 1 &&
      CLEAR_PINS_COMMAND.test(firstChild.text)
    ) {
      // deleted is in the selector so the { deleted, puzzle } index serves
      // the update rather than a collection scan
      await ChatMessages.updateAsync(
        { deleted: false, puzzle: puzzle._id, pinTs: { $exists: true } },
        { $unset: { pinTs: "" } },
        { multi: true },
      );
      return undefined;
    }

    const pinMatch = PIN_PREFIX.exec(firstChild.text);
    if (pinMatch) {
      pinTs = new Date();
      firstChild.text = firstChild.text.slice(pinMatch[0].length);
      if (firstChild.text === "") {
        content.children.shift();
      }
    }
  }

  // A reaction is shown on its parent, never in the history or the pinned
  // pane, so there is nothing for a pin on it to show
  if (pinTs && parentId && isReaction({ content, parentId })) {
    pinTs = undefined;
  }

  return { pinTs, parentId };
}
