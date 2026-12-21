import { z } from "zod";
import { foreignKey, nonEmptyString } from "../typedModel/customTypes";

// The fork's chat notification fields, spread into upstream's schema in
// ../models/ChatNotifications
export const forkChatNotificationFields = {
  // The chat message that triggered this notification, so the toast can link
  // straight to it. Rows written before this field existed lack it.
  message: foreignKey.optional(),
  // The user's dingwords that matched the message, so the toast can offer to
  // mute them. Absent when only an @-mention or role mention dinged.
  dingwords: nonEmptyString.array().optional(),
  // Whether an @-mention or role mention dinged the user (possibly as well as
  // dingwords), which a dingword mute must leave alone. Rows written before
  // this field existed lack it.
  mentioned: z.boolean().optional(),
  // The board comment thread the message belongs to (the root comment's id),
  // including when it is the root.
  thread: foreignKey.optional(),
  // The puzzles the message links to, published alongside the notification so
  // the toast can show their titles. Rows written before this field existed
  // lack it.
  mentionedPuzzles: foreignKey.array().optional(),
  // Why the user was told when it wasn't a mention or a thread they're in:
  // "boardComment" for a new comment pinned to the board card of a puzzle
  // they're on or have bookmarked (any dingwords that also matched are still
  // recorded); "voice" for a dingword said aloud in the puzzle's call, where
  // content holds the transcribed words around it and there's no message.
  reason: z.enum(["boardComment", "voice"]).optional(),
  // The puzzle whose card a "boardComment" row's comment is pinned to.
  // `puzzle` is still the board's hidden puzzle the comment was sent to.
  cardPuzzle: foreignKey.optional(),
  // How many times a "voice" row's speaker has been heard saying its
  // dingwords, as repeats within a couple of minutes fold into one row
  count: z.int32().positive().optional(),
};
