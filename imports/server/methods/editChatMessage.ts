import { check } from "meteor/check";
import editChatMessage from "../../methods/editChatMessage";
import editChatMessageAs from "../editChatMessageAs";
import defineMethod from "./defineMethod";

defineMethod(editChatMessage, {
  validate(arg) {
    check(arg, {
      messageId: String,
      content: String,
    });

    return arg;
  },

  async run({ messageId, content }) {
    check(this.userId, String);

    await editChatMessageAs(this.userId, messageId, content);
  },
});
