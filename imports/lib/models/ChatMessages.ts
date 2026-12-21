import { check, Match } from "meteor/check";
import { z } from "zod";
import { allowedEmptyString, foreignKey } from "../typedModel/customTypes";
import type { ModelType } from "../typedModel/Model";
import { Url } from "../typedModel/regexes";
import SoftDeletedModel from "../typedModel/SoftDeletedModel";
import withCommon from "../typedModel/withCommon";

const UserMentionBlock = z.object({
  type: z.literal("mention"),
  userId: foreignKey,
});
export type ChatMessageMentionNodeType = z.infer<typeof UserMentionBlock>;

const RoleMentionBlock = z.object({
  type: z.literal("role-mention"),
  roleId: z.literal("operator"), // expand this into a union if we add more roles
});
export type ChatMessageRoleMentionNodeType = z.infer<typeof RoleMentionBlock>;

const ImageBlock = z.object({
  type: z.literal("image"),
  url: z.string().regex(Url),
});
export type ChatMessageImageNodeType = z.infer<typeof ImageBlock>;

// A link to another puzzle in the same hunt, rendered with its current title
// and solvedness.
const PuzzleBlock = z.object({
  type: z.literal("puzzle"),
  puzzleId: foreignKey,
});
export type ChatMessagePuzzleNodeType = z.infer<typeof PuzzleBlock>;

const TextBlock = z.object({
  text: allowedEmptyString,
});
export type ChatMessageTextNodeType = z.infer<typeof TextBlock>;

const ContentNode = z.union([
  UserMentionBlock,
  RoleMentionBlock,
  ImageBlock,
  PuzzleBlock,
  TextBlock,
]);
export type ChatMessageContentNodeType = z.infer<typeof ContentNode>;

export const ChatMessageContent = z.object({
  type: z.literal("message"),
  children: ContentNode.array(),
});
export type ChatMessageContentType = z.infer<typeof ChatMessageContent>;

export const ChatMessagePattern: Match.Pattern = {
  type: "message",
  children: [
    Match.OneOf(
      {
        type: "mention",
        userId: String,
      },
      {
        type: "role-mention",
        roleId: "operator",
      },
      {
        type: "image",
        url: String,
      },
      {
        type: "puzzle",
        puzzleId: String,
      },
      {
        text: String,
      },
    ),
  ],
};

export function checkChatMessageContent(
  content: unknown,
): asserts content is ChatMessageContentType {
  check(content, ChatMessagePattern);
}

export function contentFromMessage(msg: string): ChatMessageContentType {
  return {
    type: "message" as const,
    children: [{ text: msg }],
  };
}

// Where a whiteboard comment is pinned. With node, x and y are an offset from
// the node's top-left corner in board units; without, they're board
// coordinates.
const CommentAnchor = z.object({
  node: foreignKey.optional(),
  // The node a free pin came off when that node left the board, so a
  // restore that brings the node back can put the pin back on it.
  detachedFrom: foreignKey.optional(),
  x: z.number(),
  y: z.number(),
  // On a service board, the puzzle of the card the pin is on, set by the
  // service (which knows its nodes) so a comment can tell that puzzle's
  // people
  puzzle: foreignKey.optional(),
  resolvedAt: z.date().optional(),
  resolvedBy: foreignKey.optional(),
});
export type ChatMessageCommentAnchorType = z.infer<typeof CommentAnchor>;

const ChatMessage = withCommon(
  z.object({
    hunt: foreignKey,
    // The puzzle to which this chat was sent.
    puzzle: foreignKey,
    // The message contents. Optional if the message has been deleted.
    content: ChatMessageContent.optional(),
    // If absent, this message is considered a "system" message
    sender: foreignKey.optional(),
    // The date this message was sent.  Used for ordering chats in the log.
    timestamp: z.date(),
    // If true, the message has been edited.
    edited: z.boolean().optional(),
    // When set, the message is pinned to the top of the puzzle's chat.
    pinTs: z.date().optional(),
    // The message this one replies to (or, for a reaction, the message it
    // reacts to). Always another message on the same puzzle.
    parentId: foreignKey.optional(),
    // Set on the message that starts a whiteboard comment thread. Replies are
    // ordinary chat replies to it.
    comment: CommentAnchor.optional(),
    // The comment a reply (at any depth) belongs to. Written only by the
    // server.
    thread: foreignKey.optional(),
    // When the sender last changed the message's content, set beside
    // `edited`.
    editedAt: z.date().optional(),
  }),
);
const ChatMessages = new SoftDeletedModel("jr_chatmessages", ChatMessage);
ChatMessages.addIndex({ deleted: 1, puzzle: 1 });
ChatMessages.addIndex({ hunt: 1, createdAt: 1 });
// The puzzle history publications read everything a user sent or was
// mentioned in across their hunts. A per-user scan gets its own index only
// where writes come at human pace, as chat's do: call and document activity
// ride their hunt indexes, and Guesses is small enough not to need one.
ChatMessages.addIndex({ hunt: 1, sender: 1 });
ChatMessages.addIndex({ hunt: 1, "content.children.userId": 1 });
ChatMessages.addIndex(
  { thread: 1 },
  { partialFilterExpression: { thread: { $exists: true } } },
);
ChatMessages.addIndex(
  { puzzle: 1, "comment.node": 1 },
  { partialFilterExpression: { comment: { $exists: true } } },
);
export type ChatMessageType = ModelType<typeof ChatMessages>;

export default ChatMessages;
