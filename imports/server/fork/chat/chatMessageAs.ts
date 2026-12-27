import { checkChatMessageContent } from "../../../lib/models/ChatMessages";
import { findRequestUser, ownChatMessage } from "../../access";
import mutateChatMessageInternal from "../../mutateChatMessageInternal";

// Chat's edit and delete methods, for the board service acting on someone's
// behalf. A board comment's first message is deleted with deleteComment.
export async function editChatMessageAs(
  userId: string,
  chatMessageId: string,
  content: string,
) {
  const contentObj = JSON.parse(content);
  checkChatMessageContent(contentObj);
  const { chatMessage } = await ownChatMessage(await findRequestUser(userId), {
    chatMessageId,
  });
  await mutateChatMessageInternal({ chatMessage, content: contentObj });
}

export async function deleteChatMessageAs(
  userId: string,
  chatMessageId: string,
) {
  const { chatMessage } = await ownChatMessage(await findRequestUser(userId), {
    chatMessageId,
  });
  await mutateChatMessageInternal({ chatMessage });
}
