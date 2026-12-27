import { check } from "meteor/check";
import removeChatReaction from "../../methods/removeChatReaction";
import { loggedIn } from "../access";
import removeChatReactionAs from "../removeChatReactionAs";
import defineMethod from "./defineMethod";

defineMethod(removeChatReaction, {
  access: loggedIn,
  async run({ messageId }) {
    check(this.userId, String);

    await removeChatReactionAs(this.userId, messageId);
  },
});
