import { checkChatMessageContent } from "../../../lib/models/ChatMessages";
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
  await mutateChatMessageInternal({
    chatMessageId,
    userId,
    content: contentObj,
  });
}

export async function deleteChatMessageAs(
  userId: string,
  chatMessageId: string,
) {
  await mutateChatMessageInternal({ chatMessageId, userId });
}
