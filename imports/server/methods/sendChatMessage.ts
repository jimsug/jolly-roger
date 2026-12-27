import { checkChatMessageContent } from "../../lib/models/ChatMessages";
import sendChatMessage from "../../methods/sendChatMessage";
import { puzzleMember } from "../access";
import prepareChatMessage from "../fork/chat/prepareChatMessage";
import sendChatMessageWithThreads from "../fork/chat/sendChatMessageWithThreads";
import defineMethod from "./defineMethod";

defineMethod(sendChatMessage, {
  access: puzzleMember,
  async run({ content, parentId }, { user, puzzle }) {
    const contentObj = JSON.parse(content);
    checkChatMessageContent(contentObj);

    const fork = await prepareChatMessage({
      userId: user._id,
      puzzle,
      content: contentObj,
      parentId,
    });
    if (!fork) {
      return;
    }

    await sendChatMessageWithThreads({
      puzzleId: puzzle._id,
      content: contentObj,
      sender: user._id,
      ...fork,
    });
  },
});
