import { Accounts } from "meteor/accounts-base";
import { Random } from "meteor/random";
import { assert } from "chai";
import sinon from "sinon";
import FixtureHunt from "../../../../imports/FixtureHunt";
import ChatMessageRevisions from "../../../../imports/lib/models/ChatMessageRevisions";
import type { ChatMessageContentType } from "../../../../imports/lib/models/ChatMessages";
import ChatMessages, {
  contentFromMessage,
} from "../../../../imports/lib/models/ChatMessages";
import ChatNotifications from "../../../../imports/lib/models/ChatNotifications";
import Documents from "../../../../imports/lib/models/Documents";
import Hunts from "../../../../imports/lib/models/Hunts";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import Settings from "../../../../imports/lib/models/Settings";
import deleteChatMessage from "../../../../imports/methods/deleteChatMessage";
import editChatMessage from "../../../../imports/methods/editChatMessage";
import deleteChatComment from "../../../../imports/methods/fork/deleteChatComment";
import sendChatMessage from "../../../../imports/methods/sendChatMessage";
import setChatMessagePin from "../../../../imports/methods/setChatMessagePin";
import sendChatMessageWithThreads from "../../../../imports/server/fork/chat/sendChatMessageWithThreads";
import GlobalHooks from "../../../../imports/server/GlobalHooks";
import makeFixtureHunt from "../../../../imports/server/makeFixtureHunt";
import asUser from "../../../lib/asUser";
import resetDatabase from "../../../lib/resetDatabase";

const huntId = FixtureHunt._id;
const puzzleId = FixtureHunt.puzzles[0]!._id;

async function makeUser(email: string, roles: string[], dingwords?: string[]) {
  const userId = await Accounts.createUserAsync({
    email,
    password: "password",
  });
  await MeteorUsers.updateAsync(userId, {
    $set: {
      displayName: email,
      hunts: [huntId],
      roles: { [huntId]: roles },
      ...(dingwords ? { dingwords } : {}),
    },
  });
  return userId;
}

describe("editing and deleting chat messages", function () {
  this.timeout(30000);

  let operator: string;
  let sender: string;
  let other: string;
  let dinged: string;
  let backingId: string;

  before(async function () {
    await resetDatabase("editing and deleting chat messages");
    operator = await makeUser("operator@example.com", ["operator"]);
    sender = await makeUser("sender@example.com", []);
    other = await makeUser("other@example.com", []);
    dinged = await makeUser("dinged@example.com", [], ["crossword"]);
    await makeFixtureHunt(operator);
    // A service board's chat, where its comments live
    backingId = await asUser(operator, () =>
      Puzzles.insertAsync({
        hunt: huntId,
        title: "Whiteboard",
        kind: "whiteboard",
        tags: [],
        answers: [],
        expectedAnswerCount: 0,
      }),
    );
    await asUser(operator, () =>
      Documents.insertAsync({
        hunt: huntId,
        provider: "board",
        value: {
          id: "board1",
          url: "https://board.example.test/boards/board1",
          chatPuzzle: backingId,
        },
      }),
    );
  });

  beforeEach(async function () {
    await ChatMessages.collection.rawCollection().deleteMany({});
    await ChatMessageRevisions.collection.rawCollection().deleteMany({});
    await ChatNotifications.collection.rawCollection().deleteMany({});
    await Hunts.updateAsync(huntId, { $set: { isArchived: false } });
    await MeteorUsers.updateAsync(sender, { $set: { hunts: [huntId] } });
  });

  // Sends a message and returns it. Texts must be unique within a test.
  const send = async (
    userId: string,
    text: string,
    {
      puzzle = puzzleId,
      ...rest
    }: {
      puzzle?: string;
      parentId?: string;
    } = {},
  ) => {
    await asUser(userId, () =>
      sendChatMessage.callPromise({
        puzzleId: puzzle,
        content: JSON.stringify(contentFromMessage(text)),
        ...rest,
      }),
    );
    return (await ChatMessages.findOneAsync({
      puzzle,
      "content.children.text": text,
    }))!;
  };
  const edit = (
    userId: string,
    messageId: string,
    content: ChatMessageContentType,
  ) =>
    asUser(userId, () =>
      editChatMessage.callPromise({
        chatMessageId: messageId,
        content: JSON.stringify(content),
      }),
    );
  const remove = (userId: string, messageId: string) =>
    asUser(userId, () =>
      deleteChatMessage.callPromise({ chatMessageId: messageId }),
    );
  const removeComment = (userId: string, messageId: string) =>
    asUser(userId, () =>
      deleteChatComment.callPromise({ chatMessageId: messageId }),
    );
  const reload = async (id: string) =>
    (await ChatMessages.findOneAllowingDeletedAsync(id))!;
  // The board service posts comments; chat's own methods only reply to them
  const comment = async (userId: string, text: string) => {
    await asUser(userId, () =>
      sendChatMessageWithThreads({
        puzzleId: backingId,
        content: contentFromMessage(text),
        sender: userId,
        comment: { x: 10, y: 20 },
      }),
    );
    return (await ChatMessages.findOneAsync({
      puzzle: backingId,
      "content.children.text": text,
    }))!;
  };

  // Takes the sender out of the hunt, as an operator removing them would
  const leaveHunt = () =>
    MeteorUsers.updateAsync(sender, { $set: { hunts: [] } });

  describe("edit", function () {
    it("changes the content and keeps the reply, pin and thread", async function () {
      const root = await comment(sender, "a comment");
      const reply = await send(sender, "frist", {
        puzzle: backingId,
        parentId: root._id,
      });
      await asUser(sender, () =>
        setChatMessagePin.callPromise({ messageId: reply._id, pinned: true }),
      );
      const pinned = await reload(reply._id);

      await edit(sender, reply._id, contentFromMessage("first"));
      const edited = await reload(reply._id);
      assert.deepEqual(edited.content, contentFromMessage("first"));
      assert.equal(edited.parentId, root._id);
      assert.equal(edited.thread, root._id);
      assert.deepEqual(edited.pinTs, pinned.pinTs);
      assert.isTrue(edited.edited);
      assert.instanceOf(edited.editedAt, Date);
      assert.deepEqual(edited.timestamp, reply.timestamp);
    });

    it("keeps a comment's pin on the board", async function () {
      const root = await comment(sender, "on the board");
      await edit(sender, root._id, contentFromMessage("still on the board"));
      const edited = await reload(root._id);
      assert.deepEqual(edited.comment, root.comment);
      assert.deepEqual(
        edited.content,
        contentFromMessage("still on the board"),
      );
    });

    it("refuses anyone but the sender", async function () {
      const message = await send(sender, "mine");
      await assert.isRejected(
        edit(other, message._id, contentFromMessage("yours")),
        /only edit your own/,
      );
      await assert.isRejected(
        edit(operator, message._id, contentFromMessage("theirs")),
        /only edit your own/,
      );
      assert.deepEqual((await reload(message._id)).content, message.content);
    });

    it("refuses a system message", async function () {
      await asUser(operator, () =>
        sendChatMessageWithThreads({
          puzzleId,
          content: contentFromMessage("from the server"),
          sender: undefined,
        }),
      );
      const system = (await ChatMessages.findOneAsync({ puzzle: puzzleId }))!;
      await assert.isRejected(
        edit(sender, system._id, contentFromMessage("from me")),
        /only edit your own/,
      );
    });

    it("refuses a reaction, or a reply turned into one", async function () {
      const parent = await send(other, "solved it");
      const reaction = await send(sender, "🎉", { parentId: parent._id });
      await assert.isRejected(
        edit(sender, reaction._id, contentFromMessage("🔥")),
        /reaction can't be edited/,
      );
      const reply = await send(sender, "nice one", { parentId: parent._id });
      await assert.isRejected(
        edit(sender, reply._id, contentFromMessage("👍")),
        /into a reaction/,
      );
    });

    it("refuses a deleted message", async function () {
      const message = await send(sender, "gone soon");
      await remove(sender, message._id);
      await assert.isRejected(
        edit(sender, message._id, contentFromMessage("back")),
        /Cannot edit a deleted message/,
      );
      assert.isUndefined((await reload(message._id)).content);
    });

    it("refuses content send would refuse, or nothing at all", async function () {
      const message = await send(sender, "something");
      await assert.isRejected(
        asUser(sender, () =>
          editChatMessage.callPromise({
            chatMessageId: message._id,
            content: JSON.stringify({ type: "message", children: [{}] }),
          }),
        ),
        /Match error/,
      );
      await assert.isRejected(
        edit(sender, message._id, contentFromMessage("   ")),
        /to nothing/,
      );
      await assert.isRejected(
        edit(sender, message._id, {
          type: "message",
          children: [{ type: "puzzle", puzzleId: "notAPuzzleIdAtAll" }],
        }),
        /is not in hunt/,
      );
      assert.deepEqual((await reload(message._id)).content, message.content);
    });

    it("takes images only from the image bucket, but keeps the ones a message has", async function () {
      const bucket = "https://s3.us-east-1.amazonaws.com/jr-test-images/";
      await Settings.insertAsync({
        name: "s3.image_bucket",
        value: { bucketName: "jr-test-images", bucketRegion: "us-east-1" },
        createdBy: operator,
      });
      try {
        const ours = `${bucket}${huntId}/${puzzleId}/${Random.id()}`;
        const theirs = "https://tracker.example.com/pixel.png";
        const anotherHunts = `${bucket}${Random.id()}/${Random.id()}/${Random.id()}`;
        const withImage = (url: string, words: string) => ({
          type: "message" as const,
          children: [{ type: "image" as const, url }, { text: words }],
        });
        const sendContent = (content: ChatMessageContentType) =>
          asUser(sender, () =>
            sendChatMessage.callPromise({
              puzzleId,
              content: JSON.stringify(content),
            }),
          );
        await sendContent(withImage(ours, "an upload"));
        await assert.isRejected(
          sendContent(withImage(theirs, "a tracker")),
          /isn't one we stored/,
        );
        await assert.isRejected(
          sendContent(withImage(anotherHunts, "another hunt's upload")),
          /isn't one we stored/,
        );

        // One from before, wherever it is, can stay through an edit
        const old = await asUser(sender, () =>
          ChatMessages.insertAsync({
            puzzle: puzzleId,
            hunt: huntId,
            sender,
            content: withImage(theirs, "from before"),
            timestamp: new Date(),
          }),
        );
        await edit(sender, old, withImage(theirs, "from before, edited"));
        await assert.isRejected(
          edit(sender, old, {
            type: "message",
            children: [
              { type: "image", url: theirs },
              { type: "image", url: `${theirs}?again` },
            ],
          }),
          /isn't one we stored/,
        );
        await assert.isRejected(
          edit(sender, old, withImage(anotherHunts, "from another hunt")),
          /isn't one we stored/,
        );
        await edit(sender, old, withImage(ours, "swapped for an upload"));
      } finally {
        await Settings.removeAsync({ name: "s3.image_bucket" });
      }
    });

    it("refuses a sender who has left the hunt", async function () {
      const message = await send(sender, "said while a member");
      await leaveHunt();
      await assert.isRejected(
        edit(sender, message._id, contentFromMessage("said after leaving")),
        /not a member/,
      );
      assert.deepEqual((await reload(message._id)).content, message.content);
    });

    it("allows an ordinary message on an archived hunt", async function () {
      const message = await send(sender, "before the archive");
      await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
      await edit(sender, message._id, contentFromMessage("after the archive"));
      assert.deepEqual(
        (await reload(message._id)).content,
        contentFromMessage("after the archive"),
      );
    });

    it("refuses a comment thread on an archived hunt", async function () {
      const root = await comment(sender, "before the archive");
      await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
      await assert.isRejected(
        edit(sender, root._id, contentFromMessage("after the archive")),
        /archived/,
      );
    });

    it("runs no hooks and sends no new notifications", async function () {
      const message = await send(sender, "an ordinary message");
      const hooks = sinon.spy(GlobalHooks, "runChatMessageCreatedHooks");
      try {
        await edit(sender, message._id, {
          type: "message",
          children: [
            { type: "mention", userId: other },
            { text: " is the crossword done?" },
          ],
        });
        assert.isTrue(hooks.notCalled, "Discord and the other hooks don't run");
      } finally {
        hooks.restore();
      }
      assert.equal(
        await ChatNotifications.find({}).countAsync(),
        0,
        "Neither the mention nor the dingword notifies",
      );
    });
  });

  describe("delete", function () {
    it("leaves a placeholder, keeping replies", async function () {
      const message = await send(sender, "the crossword is a trap");
      const reply = await send(other, "agreed", { parentId: message._id });
      const reaction = await send(other, "👍", { parentId: message._id });
      await asUser(other, () =>
        setChatMessagePin.callPromise({ messageId: message._id, pinned: true }),
      );
      assert.equal(
        await ChatNotifications.find({ message: message._id }).countAsync(),
        1,
        "The dingword notified",
      );

      await remove(sender, message._id);
      const deleted = await reload(message._id);
      assert.isFalse(deleted.deleted, "still published");
      assert.isUndefined(deleted.content);
      assert.deepEqual(
        await ChatMessageRevisions.find({ chatMessage: message._id }).mapAsync(
          (revision) => revision.content,
        ),
        [message.content],
        "What it said is kept as a revision, as upstream keeps it",
      );
      assert.isUndefined(deleted.pinTs);
      assert.equal(deleted.sender, sender);
      assert.deepEqual(deleted.timestamp, message.timestamp);
      assert.isUndefined(
        await ChatMessages.findOneAllowingDeletedAsync(reaction._id),
        "Reactions go",
      );
      const kept = await reload(reply._id);
      assert.equal(kept.parentId, message._id, "Replies stay");
      assert.deepEqual(kept.content, reply.content);
      assert.equal(
        await ChatNotifications.find({ message: message._id }).countAsync(),
        0,
        "Its notifications go",
      );
    });

    it("takes away mention and thread notifications too", async function () {
      const root = await comment(other, "a comment");
      await send(sender, "a reply that will go", {
        puzzle: backingId,
        parentId: root._id,
      });
      const reply = (await ChatMessages.findOneAsync({
        parentId: root._id,
      }))!;
      const mention = await asUser(sender, async () => {
        await sendChatMessage.callPromise({
          puzzleId,
          content: JSON.stringify({
            type: "message",
            children: [{ type: "mention", userId: other }, { text: " look" }],
          }),
        });
        return (await ChatMessages.findOneAsync({
          puzzle: puzzleId,
          sender,
        }))!;
      });
      assert.equal(
        await ChatNotifications.find({
          message: { $in: [reply._id, mention._id] },
        }).countAsync(),
        2,
      );
      await remove(sender, reply._id);
      await remove(sender, mention._id);
      assert.equal(await ChatNotifications.find({}).countAsync(), 0);
    });

    it("refuses anyone but the sender", async function () {
      const message = await send(sender, "keep this");
      await assert.isRejected(remove(other, message._id), /only edit your own/);
      await assert.isRejected(
        remove(operator, message._id),
        /only edit your own/,
      );
      const kept = await reload(message._id);
      assert.deepEqual(kept.content, message.content);
    });

    it("refuses a reaction", async function () {
      const parent = await send(other, "something to react to");
      const reaction = await send(sender, "🎉", { parentId: parent._id });
      await assert.isRejected(
        remove(sender, reaction._id),
        /taken back, not deleted/,
      );
    });

    it("refuses a sender who has left the hunt", async function () {
      const message = await send(sender, "still here");
      await leaveHunt();
      await assert.isRejected(remove(sender, message._id), /not a member/);
      const kept = await reload(message._id);
      assert.deepEqual(kept.content, message.content);
    });

    it("allows an ordinary message on an archived hunt", async function () {
      const message = await send(sender, "archived but going");
      await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
      await remove(sender, message._id);
      assert.isUndefined((await reload(message._id)).content);
    });

    it("refuses the second time", async function () {
      const message = await send(sender, "delete me twice");
      await remove(sender, message._id);
      await assert.isRejected(
        remove(sender, message._id),
        /Cannot edit a deleted message/,
      );
    });

    it("takes away notifications written before they named their message", async function () {
      const message = await send(sender, "an old crossword note");
      await ChatNotifications.collection
        .rawCollection()
        .updateMany({ user: dinged }, { $unset: { message: 1 } });
      assert.equal(
        await ChatNotifications.find({ user: dinged }).countAsync(),
        1,
      );

      await remove(sender, message._id);
      assert.equal(
        await ChatNotifications.find({ user: dinged }).countAsync(),
        0,
      );
    });

    it("leaves nothing to pin or react to", async function () {
      const message = await send(sender, "pin me later");
      await remove(sender, message._id);
      await assert.isRejected(
        asUser(other, () =>
          setChatMessagePin.callPromise({
            messageId: message._id,
            pinned: true,
          }),
        ),
        /has been deleted/,
      );
      await asUser(other, () =>
        setChatMessagePin.callPromise({
          messageId: message._id,
          pinned: false,
        }),
      );
      assert.isUndefined((await reload(message._id)).pinTs);

      await assert.isRejected(
        asUser(other, () =>
          sendChatMessage.callPromise({
            puzzleId,
            content: JSON.stringify(contentFromMessage("👍")),
            parentId: message._id,
          }),
        ),
        /has been deleted/,
      );
      assert.equal(
        await ChatMessages.find({ parentId: message._id }).countAsync(),
        0,
      );

      // It can still be replied to
      const reply = await send(other, "what did it say?", {
        parentId: message._id,
      });
      assert.equal(reply.parentId, message._id);
    });

    describe("in a comment thread", function () {
      it("leaves a comment to the comment rules", async function () {
        const root = await comment(sender, "my comment");
        await assert.isRejected(
          remove(sender, root._id),
          /deleted with its thread/,
        );
        await send(other, "a reply", { puzzle: backingId, parentId: root._id });
        await assert.isRejected(
          removeComment(other, root._id),
          /Only its author/,
        );
        await assert.isRejected(
          removeComment(sender, root._id),
          /Someone has replied/,
        );
        const kept = await reload(root._id);
        assert.isFalse(kept.deleted);
        assert.deepEqual(kept.content, root.content);
      });

      it("refuses a reply that lands while the author is deleting the thread", async function () {
        const root = await comment(sender, "about to go");
        const find = ChatMessages.find.bind(ChatMessages);
        let reply: Promise<unknown> | undefined;
        const stub = sinon
          .stub(ChatMessages, "find")
          .callsFake((...args: Parameters<typeof find>) => {
            const selector = args[0] as Record<string, unknown> | undefined;
            if (!reply && selector?.thread === root._id) {
              reply = send(other, "wait, I have thoughts", {
                puzzle: backingId,
                parentId: root._id,
              });
              // Kept from being reported unhandled before it's awaited below
              reply.catch(() => undefined);
            }
            return find(...args);
          });
        try {
          await removeComment(sender, root._id);
        } finally {
          stub.restore();
        }
        assert.ok(reply);
        await assert.isRejected(reply);
        assert.isTrue((await reload(root._id)).deleted);
        assert.equal(
          await ChatMessages.find({ thread: root._id }).countAsync(),
          0,
        );
      });

      it("lets the author remove a thread with no replies", async function () {
        const root = await comment(sender, "a lonely comment");
        await removeComment(sender, root._id);
        assert.isTrue((await reload(root._id)).deleted);
      });

      it("leaves a reply as a placeholder", async function () {
        const root = await comment(sender, "is this right?");
        const reply = await send(other, "no", {
          puzzle: backingId,
          parentId: root._id,
        });
        await remove(other, reply._id);
        const deleted = await reload(reply._id);
        assert.isUndefined(deleted.content);
        assert.equal(deleted.thread, root._id);

        // It still stops the author taking the whole thread back
        await assert.isRejected(
          removeComment(sender, root._id),
          /Someone has replied/,
        );
        assert.isFalse((await reload(root._id)).deleted);
      });

      it("refuses a reply on an archived hunt", async function () {
        const root = await comment(sender, "archived soon");
        const reply = await send(other, "a reply to keep", {
          puzzle: backingId,
          parentId: root._id,
        });
        await Hunts.updateAsync(huntId, { $set: { isArchived: true } });
        await assert.isRejected(remove(other, reply._id), /archived/);
        assert.isDefined((await reload(reply._id)).content);
      });
    });

    it("leaves dingwords alone for someone who wasn't notified", async function () {
      const message = await send(sender, "nothing to see here");
      const theirs = await send(other, "the crossword again");
      await remove(sender, message._id);
      assert.equal(
        await ChatNotifications.find({
          user: dinged,
          message: theirs._id,
        }).countAsync(),
        1,
      );
    });
  });
});
