import { check, Match } from "meteor/check";
import boardServiceComment from "../../methods/boardServiceComment";
import { commentAs } from "../boardComments";
import defineMethod from "./defineMethod";

const Anchor = {
  node: Match.Optional(String),
  x: Number,
  y: Number,
  puzzle: Match.Optional(String),
};

defineMethod(boardServiceComment, {
  validate(arg) {
    check(arg, {
      token: String,
      action: Match.OneOf(
        {
          op: "post" as const,
          id: String,
          content: String,
          anchor: Match.Optional(Anchor),
          parentId: Match.Optional(String),
        },
        { op: "edit" as const, messageId: String, content: String },
        { op: "delete" as const, messageId: String },
        { op: "react" as const, messageId: String, emoji: String, on: Boolean },
        { op: "resolve" as const, messageId: String, resolved: Boolean },
      ),
    });
    return arg;
  },

  run({ token, action }) {
    return commentAs(this.userId, token, action);
  },
});
