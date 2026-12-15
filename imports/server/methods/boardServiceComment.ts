import boardServiceComment from "../../methods/boardServiceComment";
import { commentAs } from "../boardComments";
import defineMethod from "./defineMethod";

defineMethod(boardServiceComment, {
  run({ token, action }) {
    return commentAs(this.userId, token, action);
  },
});
