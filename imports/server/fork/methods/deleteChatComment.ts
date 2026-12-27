import { check } from "meteor/check";
import deleteChatComment from "../../../methods/fork/deleteChatComment";
import { loggedIn } from "../../access";
import { deleteComment } from "../../commentThreads";
import defineMethod from "../../methods/defineMethod";

defineMethod(deleteChatComment, {
  access: loggedIn,
  async run({ chatMessageId }) {
    check(this.userId, String);

    await deleteComment(this.userId, chatMessageId);
  },
});
