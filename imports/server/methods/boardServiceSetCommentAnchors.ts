import boardServiceSetCommentAnchors from "../../methods/boardServiceSetCommentAnchors";
import { setCommentAnchors } from "../boardComments";
import defineMethod from "./defineMethod";

defineMethod(boardServiceSetCommentAnchors, {
  async run({ scope, updates }) {
    await setCommentAnchors(this.userId, scope, updates);
  },
});
