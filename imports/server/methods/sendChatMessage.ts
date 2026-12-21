import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import { checkChatMessageContent } from "../../lib/models/ChatMessages";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Puzzles from "../../lib/models/Puzzles";
import { userIsInHunt } from "../../lib/permission_stubs";
import sendChatMessage from "../../methods/sendChatMessage";
import prepareChatMessage from "../fork/chat/prepareChatMessage";
import sendChatMessageWithThreads from "../fork/chat/sendChatMessageWithThreads";
import defineMethod from "./defineMethod";

defineMethod(sendChatMessage, {
  async run({ puzzleId, content, parentId }) {
    check(this.userId, String);
    const contentObj = JSON.parse(content);
    checkChatMessageContent(contentObj);

    const puzzle = await Puzzles.findOneAsync(puzzleId, {
      projection: { hunt: 1 },
    });
    if (!puzzle) {
      throw new Meteor.Error(404, "Unknown puzzle");
    }

    const user = await MeteorUsers.findOneAsync(this.userId);
    if (!user || !userIsInHunt(user, puzzle.hunt)) {
      throw new Meteor.Error(
        403,
        `You are not a member of the hunt ${puzzle.hunt} and thus cannot send chat messages in that hunt`,
      );
    }

    const fork = await prepareChatMessage({
      userId: this.userId,
      puzzle,
      content: contentObj,
      parentId,
    });
    if (!fork) {
      return;
    }

    await sendChatMessageWithThreads({
      puzzleId,
      content: contentObj,
      sender: this.userId,
      ...fork,
    });
  },
});
