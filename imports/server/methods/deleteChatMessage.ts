import { check } from "meteor/check";
import deleteChatMessage from "../../methods/deleteChatMessage";
import deleteChatMessageAs from "../deleteChatMessageAs";
import defineMethod from "./defineMethod";

defineMethod(deleteChatMessage, {
  async run({ messageId }) {
    check(this.userId, String);

    await deleteChatMessageAs(this.userId, messageId);
  },
});
