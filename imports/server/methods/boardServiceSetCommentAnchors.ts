import { check, Match } from "meteor/check";
import { Meteor } from "meteor/meteor";
import boardServiceSetCommentAnchors, {
  MAX_ANCHOR_UPDATES,
} from "../../methods/boardServiceSetCommentAnchors";
import { setCommentAnchors } from "../boardComments";
import defineMethod from "./defineMethod";

defineMethod(boardServiceSetCommentAnchors, {
  validate(arg) {
    check(arg, {
      scope: { hunt: String, puzzle: Match.Optional(String) },
      updates: [
        {
          messageId: String,
          anchor: {
            node: Match.Optional(String),
            detachedFrom: Match.Optional(String),
            x: Number,
            y: Number,
            puzzle: Match.Optional(String),
          },
        },
      ],
    });
    if (arg.updates.length > MAX_ANCHOR_UPDATES) {
      throw new Meteor.Error(400, "Too many pins at once");
    }
    return arg;
  },

  async run({ scope, updates }) {
    await setCommentAnchors(this.userId, scope, updates);
  },
});
