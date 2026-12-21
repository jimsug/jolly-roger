import { check } from "meteor/check";
import deleteChatComment from "../../../methods/fork/deleteChatComment";
import { deleteComment } from "../../commentThreads";
import defineMethod from "../../methods/defineMethod";

defineMethod(deleteChatComment, {
  async run({ chatMessageId }) {
    check(this.userId, String);

    await deleteComment(this.userId, chatMessageId);
  },
});
