import boardServiceSetCommentAnchors from "../../methods/boardServiceSetCommentAnchors";
import { anyone } from "../access";
import { setCommentAnchors } from "../boardComments";
import defineMethod from "./defineMethod";

defineMethod(boardServiceSetCommentAnchors, {
  access: anyone,
  async run({ scope, updates }) {
    await setCommentAnchors(this.userId, scope, updates);
  },
});
