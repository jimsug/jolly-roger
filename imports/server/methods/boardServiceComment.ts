import boardServiceComment from "../../methods/boardServiceComment";
import { anyone } from "../access";
import { commentAs } from "../boardComments";
import defineMethod from "./defineMethod";

defineMethod(boardServiceComment, {
  access: anyone,
  run({ token, action }) {
    return commentAs(this.userId, token, action);
  },
});
