import { check } from "meteor/check";
import removeChatReaction from "../../methods/removeChatReaction";
import removeChatReactionAs from "../removeChatReactionAs";
import defineMethod from "./defineMethod";

defineMethod(removeChatReaction, {
  validate(arg) {
    check(arg, {
      messageId: String,
    });

    return arg;
  },

  async run({ messageId }) {
    check(this.userId, String);

    await removeChatReactionAs(this.userId, messageId);
  },
});
