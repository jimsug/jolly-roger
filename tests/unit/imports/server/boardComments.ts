import { Accounts } from "meteor/accounts-base";
import { Random } from "meteor/random";
import { assert } from "chai";
import Bookmarks from "../../../../imports/lib/models/Bookmarks";
import ChatMessages from "../../../../imports/lib/models/ChatMessages";
import ChatNotifications from "../../../../imports/lib/models/ChatNotifications";
import Documents from "../../../../imports/lib/models/Documents";
import Hunts from "../../../../imports/lib/models/Hunts";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import Settings from "../../../../imports/lib/models/Settings";
import type { BoardCommentAction } from "../../../../imports/methods/boardServiceComment";
import boardServiceComment from "../../../../imports/methods/boardServiceComment";
import boardServiceSetCommentAnchors from "../../../../imports/methods/boardServiceSetCommentAnchors";
import sendChatMessage from "../../../../imports/methods/sendChatMessage";
import {
  BOARD_TOKEN_GRACE_MS,
  signBoardToken,
} from "../../../../imports/server/board";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";

// A service board's comments, written by the board service on behalf of
// whoever's token it passes, as chat messages in the board's whiteboard
// puzzle.

const SECRET = "a shared secret at least thirty-two characters long";

describe("board service comments", function () {
  this.timeout(30000);
  let serviceUser: string;
  let member: string;
  let other: string;
  let outsider: string;
  let huntId: string;
  let chatPuzzle: string;
  let cardPuzzle: string;

  const user = (email: string) =>
    Accounts.createUserAsync({ email, password: "password" });
  const puzzle = (fields: object = {}) =>
    asUser(member, () =>
      Puzzles.insertAsync({
        hunt: huntId,
        title: "A puzzle",
        tags: [],
        answers: [],
        expectedAnswerCount: 1,
        ...fields,
      }),
    );

  beforeEach(async function () {
    await resetDatabase("board service comments");
    serviceUser = await user("board@example.com");
    member = await user("member@example.com");
    other = await user("other@example.com");
    outsider = await user("outsider@example.com");
    huntId = await createTestHunt(member);
    await MeteorUsers.updateAsync(
      { _id: { $in: [serviceUser, member, other] } },
      { $set: { hunts: [huntId] } },
      { multi: true },
    );
    await MeteorUsers.updateAsync(serviceUser, {
      $set: { serviceAccount: true },
    });
    await asUser(serviceUser, () =>
      Settings.insertAsync({
        name: "board.service",
        value: {
          url: "https://board.example.test",
          secret: SECRET,
          serviceUserId: serviceUser,
        },
      }),
    );
    chatPuzzle = await puzzle({ kind: "whiteboard", expectedAnswerCount: 0 });
    cardPuzzle = await puzzle({ title: "Crossword" });
    await asUser(member, () =>
      Documents.insertAsync({
        hunt: huntId,
        provider: "board",
        value: {
          id: "board1",
          url: "https://board.example.test/boards/board1",
          chatPuzzle,
        },
      }),
    );
  });

  const tokenFor = (userId: string, fields: object = {}) =>
    signBoardToken(
      {
        v: 1,
        scope: { hunt: huntId },
        user: userId,
        name: "Someone",
        mayEdit: true,
        operator: false,
        assignedOperator: false,
        exp: Date.now() + 60_000,
        ...fields,
      },
      SECRET,
    );
  const act = (
    action: BoardCommentAction,
    {
      as = member,
      caller = serviceUser,
    }: { as?: string; caller?: string } = {},
  ) =>
    asUser(caller, () =>
      boardServiceComment.callPromise({ token: tokenFor(as), action }),
    );
  const text = (value: string) =>
    JSON.stringify({ type: "message", children: [{ text: value }] });
  const pin = () =>
    act({
      op: "post",
      id: Random.id(),
      content: text("What's this?"),
      anchor: { node: Random.id(), x: 10, y: 20, puzzle: cardPuzzle },
    }) as Promise<string>;

  const rejects = async (promise: Promise<unknown>, reason: RegExp) => {
    try {
      await promise;
    } catch (error) {
      assert.match(String((error as { reason?: string }).reason), reason);
      return;
    }
    assert.fail("Expected a refusal");
  };

  it("posts a pinned comment in the board's chat as the token's person", async function () {
    const id = Random.id();
    const anchor = { node: Random.id(), x: 10, y: 20, puzzle: cardPuzzle };
    assert.equal(
      await act({ op: "post", id, content: text("Hello"), anchor }),
      id,
    );
    const message = await ChatMessages.findOneAsync(id);
    assert.equal(message?.puzzle, chatPuzzle);
    assert.equal(message?.sender, member);
    assert.deepEqual(message?.comment, anchor);
  });

  it("lands a retried post once, and won't reuse someone else's id", async function () {
    const id = Random.id();
    const action = {
      op: "post" as const,
      id,
      content: text("Once"),
      anchor: { x: 1, y: 2 },
    };
    await act(action);
    await act(action);
    assert.equal(
      await ChatMessages.find({ puzzle: chatPuzzle }).countAsync(),
      1,
    );
    await rejects(act(action, { as: other }), /taken/);
  });

  it("replies, reacts, edits, resolves and deletes", async function () {
    const root = await pin();
    const reply = (await act({
      op: "post",
      id: Random.id(),
      content: text("A reply"),
      parentId: root,
    }))!;
    assert.equal((await ChatMessages.findOneAsync(reply))?.thread, root);

    await act({ op: "react", messageId: root, emoji: "👍", on: true });
    await act({ op: "react", messageId: root, emoji: "👍", on: true });
    const reactions = () =>
      ChatMessages.find({ parentId: root, sender: member }).fetchAsync();
    assert.lengthOf(
      (await reactions()).filter((m) => m._id !== reply),
      1,
      "One reaction per emoji",
    );
    await act({ op: "react", messageId: root, emoji: "👍", on: false });
    assert.deepEqual(
      (await reactions()).map((m) => m._id),
      [reply],
    );

    await act({ op: "edit", messageId: reply, content: text("Edited") });
    assert.deepEqual(
      (await ChatMessages.findOneAsync(reply))?.content?.children,
      [{ text: "Edited" }],
    );

    await act({ op: "resolve", messageId: root, resolved: true });
    assert.equal(
      (await ChatMessages.findOneAsync(root))?.comment?.resolvedBy,
      member,
    );

    await act({ op: "delete", messageId: reply });
    const deletedReply = await ChatMessages.findOneAsync(reply);
    assert.isDefined(deletedReply);
    assert.isUndefined(deletedReply?.content);
    await act({ op: "delete", messageId: root });
    assert.equal(await ChatMessages.find({ thread: root }).countAsync(), 0);
    assert.isUndefined(await ChatMessages.findOneAsync(root));
  });

  it("acts only on the board's own comments", async function () {
    const elsewhere = await asUser(member, () =>
      ChatMessages.insertAsync({
        hunt: huntId,
        puzzle: cardPuzzle,
        content: { type: "message", children: [{ text: "Plain chat" }] },
        sender: member,
        timestamp: new Date(),
      }),
    );
    await rejects(
      act({ op: "edit", messageId: elsewhere, content: text("Nope") }),
      /Unknown comment/,
    );
    await rejects(
      act({
        op: "post",
        id: Random.id(),
        content: text("x"),
        parentId: elsewhere,
      }),
      /Unknown comment/,
    );
  });

  it("is for the board service only, on a good token from a member", async function () {
    await rejects(
      act(
        {
          op: "post",
          id: Random.id(),
          content: text("x"),
          anchor: { x: 0, y: 0 },
        },
        { caller: member },
      ),
      /board service/,
    );
    await rejects(
      act(
        {
          op: "post",
          id: Random.id(),
          content: text("x"),
          anchor: { x: 0, y: 0 },
        },
        { as: outsider },
      ),
      /not a member/,
    );
    const forged = `${tokenFor(member).split(".")[0]}.AAAA`;
    await rejects(
      asUser(serviceUser, () =>
        boardServiceComment.callPromise({
          token: forged,
          action: { op: "delete", messageId: Random.id() },
        }),
      ),
      /Bad board token/,
    );
    const expired = signBoardToken(
      {
        v: 1,
        scope: { hunt: huntId },
        user: member,
        name: "Someone",
        mayEdit: true,
        operator: false,
        assignedOperator: false,
        exp: Date.now() - BOARD_TOKEN_GRACE_MS - 1000,
      },
      SECRET,
    );
    await rejects(
      asUser(serviceUser, () =>
        boardServiceComment.callPromise({
          token: expired,
          action: { op: "delete", messageId: Random.id() },
        }),
      ),
      /expired/,
    );
  });

  it("refuses once the hunt is archived", async function () {
    await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
    await rejects(pin(), /archived/);
  });

  it("lets chat reply to a board comment, which the thread then holds", async function () {
    const root = await pin();
    await asUser(other, () =>
      sendChatMessage.callPromise({
        puzzleId: chatPuzzle,
        content: text("From chat"),
        parentId: root,
      }),
    );
    const replies = await ChatMessages.find({ thread: root }).fetchAsync();
    assert.deepEqual(
      replies.map((m) => m.sender),
      [other],
    );
  });

  it("tells the card's puzzle's people about a comment on its card", async function () {
    await asUser(other, () =>
      Bookmarks.insertAsync({ hunt: huntId, puzzle: cardPuzzle, user: other }),
    );
    const root = await pin();
    const notified = await ChatNotifications.findOneAsync({
      user: other,
      message: root,
    });
    assert.equal(notified?.reason, "boardComment");
    assert.equal(notified?.cardPuzzle, cardPuzzle);
  });

  describe("moving pins", function () {
    const move = (
      updates: { messageId: string; anchor: object }[],
      caller = serviceUser,
    ) =>
      asUser(caller, () =>
        boardServiceSetCommentAnchors.callPromise({
          scope: { hunt: huntId },
          updates: updates as never,
        }),
      );

    it("moves a pin off its node, keeping the thread resolved", async function () {
      const root = await pin();
      const node = (await ChatMessages.findOneAsync(root))!.comment!.node!;
      await act({ op: "resolve", messageId: root, resolved: true });
      await move([
        { messageId: root, anchor: { x: 110, y: 220, detachedFrom: node } },
      ]);
      const comment = (await ChatMessages.findOneAsync(root))?.comment;
      assert.deepInclude(comment, { x: 110, y: 220, detachedFrom: node });
      assert.notProperty(comment, "node");
      assert.notProperty(comment, "puzzle");
      assert.equal(comment?.resolvedBy, member);
    });

    it("leaves alone what isn't a pin in the board's chat, and is for the service only", async function () {
      const root = await pin();
      const reply = (await act({
        op: "post",
        id: Random.id(),
        content: text("A reply"),
        parentId: root,
      }))!;
      await move([{ messageId: reply, anchor: { x: 1, y: 1 } }]);
      assert.isUndefined((await ChatMessages.findOneAsync(reply))?.comment);
      await rejects(
        move([{ messageId: root, anchor: { x: 1, y: 1 } }], member),
        /board service/,
      );
    });
  });
});
