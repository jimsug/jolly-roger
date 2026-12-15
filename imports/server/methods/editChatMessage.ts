import { check } from "meteor/check";
import editChatMessage from "../../methods/editChatMessage";
import editChatMessageAs from "../editChatMessageAs";
import defineMethod from "./defineMethod";

defineMethod(editChatMessage, {
  async run({ messageId, content }) {
    check(this.userId, String);

    await editChatMessageAs(this.userId, messageId, content);
  },
});
