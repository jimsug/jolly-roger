import { Accounts } from "meteor/accounts-base";
import { Random } from "meteor/random";
import { assert } from "chai";
import mergeUsers from "../../../../imports/lib/jobs/mergeUsers";
import purgeHunt from "../../../../imports/lib/jobs/purgeHunt";
import ChatNotifications from "../../../../imports/lib/models/ChatNotifications";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import runJob from "../../../lib/runJob";

// Voice dings and voice settings go where the rest of a hunt's and a user's
// data goes when a hunt is purged or two users are merged
describe("voice dingword lifecycle", function () {
  this.timeout(30000);

  const newUser = async (email: string) => {
    const userId = await Accounts.createUserAsync({
      email,
      password: "password",
    });
    await MeteorUsers.updateAsync(userId, { $set: { displayName: email } });
    return userId;
  };

  // A voice ding written as reportCallSpeech writes one
  const voiceDing = async (hunt: string, user: string, sender: string) => {
    const now = new Date();
    const _id = Random.id();
    await ChatNotifications.collection.rawCollection().insertOne({
      _id,
      user,
      sender,
      hunt,
      puzzle: Random.id(),
      content: { type: "message", children: [{ text: "it's semaphore" }] },
      timestamp: now,
      dingwords: ["semaphore"],
      mentioned: false,
      reason: "voice",
      createdBy: sender,
      updatedBy: sender,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    });
    return _id;
  };

  it("purging a hunt takes its voice dings with it", async function () {
    await resetDatabase("voice dingword purge");
    const admin = await newUser("admin@example.com");
    await MeteorUsers.updateAsync(admin, {
      $set: { roles: { __GLOBAL__: ["admin"] } },
    });
    const huntId = await createTestHunt(admin, { allowVoiceDingwords: true });
    const otherHuntId = await createTestHunt(admin);
    const purged = await voiceDing(huntId, admin, admin);
    const kept = await voiceDing(otherHuntId, admin, admin);

    await runJob(purgeHunt, { huntId }, { userId: admin });

    const left = await ChatNotifications.collection
      .rawCollection()
      .find({ _id: { $in: [purged, kept] } })
      .toArray();
    assert.deepEqual(
      left.map((cn) => cn._id),
      [kept],
    );
  });

  it("merging users moves voice dings and fills voice settings the target lacks", async function () {
    await resetDatabase("voice dingword merge");
    const source = await newUser("source@example.com");
    const target = await newUser("target@example.com");
    const other = await newUser("other@example.com");
    const huntId = Random.id();
    await MeteorUsers.updateAsync(source, {
      $set: {
        voiceTranscription: true,
        voiceDingwords: true,
        voiceTranscriptionNudgeDismissed: true,
      },
    });
    await MeteorUsers.updateAsync(source, {
      $set: {
        dingwordAliases: [
          { dingword: "Siobhan", aliases: ["shavon"] },
          { dingword: "kakuro", aliases: ["cockroach"] },
        ],
      },
    });
    await MeteorUsers.updateAsync(target, {
      $set: {
        voiceDingwords: false,
        dingwordAliases: [{ dingword: "siobhan", aliases: ["shivawn"] }],
      },
    });
    const sentBySource = await voiceDing(huntId, other, source);
    const toSource = await voiceDing(huntId, source, other);

    await runJob(
      mergeUsers,
      { sourceUser: source, targetUser: target },
      { userId: target },
    );

    const merged = await MeteorUsers.findOneAsync(target);
    assert.isTrue(merged?.voiceTranscription, "filled from the source");
    assert.isTrue(merged?.voiceTranscriptionNudgeDismissed, "filled too");
    assert.isFalse(merged?.voiceDingwords, "the target's own choice stays");
    assert.sameDeepMembers(
      merged?.dingwordAliases ?? [],
      [
        { dingword: "siobhan", aliases: ["shivawn", "shavon"] },
        { dingword: "kakuro", aliases: ["cockroach"] },
      ],
      "aliases unioned per dingword, in the target's spelling",
    );

    const rows = ChatNotifications.collection.rawCollection();
    assert.equal(
      (await rows.findOne({ _id: sentBySource }))?.sender,
      target,
      "what the source said is now the target's",
    );
    assert.isNull(
      await rows.findOne({ _id: toSource }),
      "the source's own dings go, as chat dings do",
    );
  });
});
