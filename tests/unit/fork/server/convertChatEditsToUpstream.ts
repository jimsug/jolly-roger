import { Random } from "meteor/random";
import { assert } from "chai";
import ChatMessages from "../../../../imports/lib/models/ChatMessages";
import convertChatEditsToUpstream from "../../../../imports/server/fork/chat/convertChatEditsToUpstream";
import resetDatabase from "../../../lib/resetDatabase";

const raw = () =>
  ChatMessages.collection
    .rawDatabase()
    .collection<{ _id: string; [field: string]: unknown }>("jr_chatmessages");

// Inserts a chat message as the fork used to write one. Validation is
// bypassed, since a deletedAt is no longer in the schema.
async function insertForkMessage(extra: Record<string, unknown> = {}) {
  const _id = Random.id();
  await raw().insertOne(
    {
      _id,
      hunt: Random.id(),
      puzzle: Random.id(),
      content: { type: "message", children: [{ text: "as sent" }] },
      sender: Random.id(),
      timestamp: new Date(),
      deleted: false,
      createdAt: new Date(),
      createdBy: Random.id(),
      updatedAt: new Date(),
      ...extra,
    },
    { bypassDocumentValidation: true },
  );
  return _id;
}

describe("convertChatEditsToUpstream", function () {
  beforeEach(async function () {
    await resetDatabase("convertChatEditsToUpstream");
  });

  it("takes the content from a deleted message", async function () {
    const id = await insertForkMessage({
      content: { type: "message", children: [] },
      deletedAt: new Date(),
    });

    await convertChatEditsToUpstream();

    const message = await raw().findOne({ _id: id });
    assert.isNotNull(message);
    assert.notProperty(message, "content");
    assert.notProperty(message, "deletedAt");
    assert.notProperty(message, "edited");
    const loaded = await ChatMessages.findOneAsync(id);
    assert.isDefined(loaded);
    assert.isUndefined(loaded?.content);
  });

  it("drops a soft-deleted message's deletedAt too", async function () {
    const id = await insertForkMessage({
      content: { type: "message", children: [] },
      deletedAt: new Date(),
      deleted: true,
    });

    await convertChatEditsToUpstream();

    const message = await raw().findOne({ _id: id });
    assert.notProperty(message, "content");
    assert.notProperty(message, "deletedAt");
    assert.isTrue(message?.deleted);
  });

  it("marks an edited message edited, keeping when", async function () {
    const editedAt = new Date(Date.now() - 60_000);
    const id = await insertForkMessage({ editedAt });

    await convertChatEditsToUpstream();

    const message = await ChatMessages.findOneAsync(id);
    assert.isTrue(message?.edited);
    assert.deepEqual(message?.editedAt, editedAt);
    assert.deepEqual(message?.content, {
      type: "message",
      children: [{ text: "as sent" }],
    });
  });

  it("leaves other messages as they are", async function () {
    const id = await insertForkMessage({ pinTs: new Date() });
    const before = await raw().findOne({ _id: id });

    await convertChatEditsToUpstream();

    assert.deepEqual(await raw().findOne({ _id: id }), before);
  });

  it("can run again", async function () {
    const deleted = await insertForkMessage({
      content: { type: "message", children: [] },
      deletedAt: new Date(),
    });
    const edited = await insertForkMessage({ editedAt: new Date() });

    await convertChatEditsToUpstream();
    const once = await raw()
      .find({ _id: { $in: [deleted, edited] } })
      .toArray();
    await convertChatEditsToUpstream();
    const twice = await raw()
      .find({ _id: { $in: [deleted, edited] } })
      .toArray();
    assert.deepEqual(twice, once);
  });

  it("leaves a deleted message writable", async function () {
    const id = await insertForkMessage({
      content: { type: "message", children: [] },
      deletedAt: new Date(),
    });
    // The schema no longer has deletedAt, so the validator refuses any update
    await assert.isRejected(
      ChatMessages.updateAsync(id, { $set: { pinTs: new Date() } }),
      /Document failed validation/,
    );

    await convertChatEditsToUpstream();

    await ChatMessages.updateAsync(id, { $set: { pinTs: new Date() } });
    assert.instanceOf((await ChatMessages.findOneAsync(id))?.pinTs, Date);
  });
});
