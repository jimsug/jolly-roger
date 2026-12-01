import { Meteor } from "meteor/meteor";
import isReaction, { reactionEmoji } from "../lib/isReaction";
import ChatMessages from "../lib/models/ChatMessages";
import Puzzles from "../lib/models/Puzzles";
import nodeIsText from "../lib/nodeIsText";
import type {
  BoardCommentAction,
  BoardCommentAnchor,
} from "../methods/boardServiceComment";
import type { BoardCommentAnchorUpdate } from "../methods/boardServiceSetCommentAnchors";
import type { BoardScope } from "./board";
import {
  boardChatPuzzle,
  requireBoardService,
  verifyBoardToken,
} from "./board";
import assertMayCommentInChat from "./boardChatAccess";
import {
  assertStoredChatImages,
  parseChatMessageContent,
} from "./chatMessageContent";
import deleteChatMessageAs from "./deleteChatMessageAs";
import editChatMessageAs from "./editChatMessageAs";
import { isDuplicateKeyError } from "./ignoringDuplicateKeyErrors";
import removeChatReactionAs from "./removeChatReactionAs";
import sendChatMessageInternal from "./sendChatMessageInternal";
import { deleteComment, setCommentResolved } from "./whiteboardEdits";

// A service board's comments, written by the board service: it calls these
// for whoever's board token it passes (so a stolen service password alone
// can't speak for anyone), and to move pins as its board changes. The
// comments themselves are ordinary chat messages in the board's chat puzzle,
// so Jolly Roger's own hooks notify, and its chat shows and answers them.

// Coordinates a pin may have, as the board limits them
const MAX_COORDINATE = 1_000_000;

// The caller must be the configured board service's account
export async function assertBoardService(userId: string | null) {
  const service = await requireBoardService();
  if (!userId || userId !== service.serviceUserId) {
    throw new Meteor.Error(403, "Only the board service may do that");
  }
  return service;
}

const badRequest = (reason: string) => new Meteor.Error(400, reason);

async function chatOf(scope: BoardScope) {
  const chatPuzzle = await boardChatPuzzle(scope);
  if (!chatPuzzle) {
    throw new Meteor.Error(404, "This board has no chat yet");
  }
  return chatPuzzle;
}

function assertCoordinate(value: number) {
  if (!Number.isFinite(value) || Math.abs(value) > MAX_COORDINATE) {
    throw badRequest("Comments can't be pinned there");
  }
}

async function assertCardPuzzle(huntId: string, puzzleId: string | undefined) {
  if (puzzleId === undefined) return;
  const puzzle = await Puzzles.findOneAllowingDeletedAsync(puzzleId, {
    projection: { hunt: 1 },
  });
  if (puzzle?.hunt !== huntId) {
    throw badRequest("That card isn't in this hunt");
  }
}

// A message the board may act on: in the board's chat, and part of a comment
// thread (its root, a reply in it, or a reaction to either)
async function boardMessage(chatPuzzle: string, messageId: string) {
  const message = await ChatMessages.findOneAsync(messageId);
  if (
    !message ||
    message.puzzle !== chatPuzzle ||
    !(message.comment || message.thread)
  ) {
    throw new Meteor.Error(404, "Unknown comment");
  }
  return message;
}

async function post(
  userId: string,
  huntId: string,
  chatPuzzle: string,
  {
    id,
    content,
    anchor,
    parentId,
  }: {
    id: string;
    content: string;
    anchor?: BoardCommentAnchor;
    parentId?: string;
  },
): Promise<string> {
  // A retry of a post that landed: the same person's, in the same chat
  const existing = await ChatMessages.findOneAllowingDeletedAsync(id, {
    projection: { sender: 1, puzzle: 1 },
  });
  if (existing) {
    if (existing.sender === userId && existing.puzzle === chatPuzzle) {
      return id;
    }
    throw badRequest("That id is taken");
  }

  if ((anchor === undefined) === (parentId === undefined)) {
    throw badRequest("A comment needs a pin or something to reply to");
  }
  const contentObj = parseChatMessageContent(content);
  if (
    contentObj.children.every(
      (child) => nodeIsText(child) && child.text.trim() === "",
    )
  ) {
    throw badRequest("A comment can't be empty");
  }
  if (parentId !== undefined) {
    await boardMessage(chatPuzzle, parentId);
    if (isReaction({ content: contentObj, parentId })) {
      throw badRequest("Reactions go through react");
    }
  }
  if (anchor) {
    assertCoordinate(anchor.x);
    assertCoordinate(anchor.y);
    await assertCardPuzzle(huntId, anchor.puzzle);
  }
  await assertStoredChatImages(contentObj, huntId);

  try {
    return await sendChatMessageInternal({
      puzzleId: chatPuzzle,
      content: contentObj,
      sender: userId,
      ...(parentId !== undefined ? { parentId } : {}),
      ...(anchor
        ? {
            comment: {
              ...(anchor.node !== undefined ? { node: anchor.node } : {}),
              x: anchor.x,
              y: anchor.y,
              ...(anchor.puzzle !== undefined ? { puzzle: anchor.puzzle } : {}),
            },
          }
        : {}),
      id,
    });
  } catch (error) {
    // Two tries of the same post at once: the second finds the first's
    if (isDuplicateKeyError(error)) {
      const raced = await ChatMessages.findOneAllowingDeletedAsync(id);
      if (raced?.sender === userId && raced.puzzle === chatPuzzle) return id;
    }
    throw error;
  }
}

async function react(
  userId: string,
  chatPuzzle: string,
  messageId: string,
  emoji: string,
  on: boolean,
) {
  await boardMessage(chatPuzzle, messageId);
  const content = { type: "message" as const, children: [{ text: emoji }] };
  if (!isReaction({ content, parentId: messageId })) {
    throw badRequest("That isn't a reaction");
  }
  if (on) {
    await sendChatMessageInternal({
      puzzleId: chatPuzzle,
      content,
      sender: userId,
      parentId: messageId,
    });
    return;
  }
  const mine = await ChatMessages.find(
    { puzzle: chatPuzzle, parentId: messageId, sender: userId },
    { projection: { content: 1, parentId: 1 } },
  ).fetchAsync();
  const reaction = mine.find(
    (message) => isReaction(message) && reactionEmoji(message) === emoji,
  );
  if (reaction) await removeChatReactionAs(userId, reaction._id);
}

export async function commentAs(
  callerId: string | null,
  token: string,
  args: BoardCommentAction,
): Promise<string | undefined> {
  const service = await assertBoardService(callerId);
  const claims = verifyBoardToken(token, service.secret);
  if (!claims.mayEdit) {
    throw new Meteor.Error(403, "This hunt is archived");
  }
  const chatPuzzle = await chatOf(claims.scope);
  // Membership and the hunt, read fresh: a token outlives neither
  const { hunt } = await assertMayCommentInChat(claims.user, chatPuzzle);
  const userId = claims.user;

  switch (args.op) {
    case "post":
      return post(userId, hunt._id, chatPuzzle, args);
    case "edit":
      await boardMessage(chatPuzzle, args.messageId);
      await editChatMessageAs(userId, args.messageId, args.content);
      return undefined;
    case "delete": {
      const message = await boardMessage(chatPuzzle, args.messageId);
      if (message.comment) await deleteComment(userId, args.messageId);
      else await deleteChatMessageAs(userId, args.messageId);
      return undefined;
    }
    case "react":
      await react(userId, chatPuzzle, args.messageId, args.emoji, args.on);
      return undefined;
    case "resolve": {
      const message = await boardMessage(chatPuzzle, args.messageId);
      if (!message.comment) throw new Meteor.Error(404, "Unknown comment");
      await setCommentResolved(userId, args.messageId, args.resolved);
      return undefined;
    }
    default:
      throw badRequest("Unknown comment operation");
  }
}

// Moves pins as the board changes, keeping whether a thread is resolved
export async function setCommentAnchors(
  callerId: string | null,
  scope: BoardScope,
  updates: BoardCommentAnchorUpdate[],
) {
  await assertBoardService(callerId);
  const chatPuzzle = await chatOf(scope);
  for (const { messageId, anchor } of updates) {
    assertCoordinate(anchor.x);
    assertCoordinate(anchor.y);
    await assertCardPuzzle(scope.hunt, anchor.puzzle);
    const set: Record<string, unknown> = {
      "comment.x": anchor.x,
      "comment.y": anchor.y,
    };
    const unset: Record<string, 1> = {};
    for (const field of ["node", "detachedFrom", "puzzle"] as const) {
      if (anchor[field] !== undefined) set[`comment.${field}`] = anchor[field];
      else unset[`comment.${field}`] = 1;
    }
    // Only a thread's root in the board's chat has a pin to move; anything
    // else (gone since, or not the board's) is left alone
    await ChatMessages.updateAsync(
      {
        _id: messageId,
        puzzle: chatPuzzle,
        comment: { $exists: true },
      },
      {
        $set: set,
        ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
      },
    );
  }
}
