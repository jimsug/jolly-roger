import { Accounts } from "meteor/accounts-base";
import { Random } from "meteor/random";
import { assert } from "chai";
import mergeUsers from "../../../../imports/lib/jobs/mergeUsers";
import ChatMessages from "../../../../imports/lib/models/ChatMessages";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import PuzzleInterests from "../../../../imports/lib/models/PuzzleInterests";
import resetDatabase from "../../../lib/resetDatabase";
import runJob from "../../../lib/runJob";

async function createUser(email: string, displayName: string) {
  const userId = await Accounts.createUserAsync({
    email,
    password: "password",
  });
  await MeteorUsers.updateAsync(userId, { $set: { displayName } });
  return userId;
}

function runMergeJob(sourceUser: string, targetUser: string) {
  return runJob(mergeUsers, { sourceUser, targetUser }, { userId: targetUser });
}

// The fork's part of the user merge (imports/server/fork/mergeUsers.ts)
describe("user merge: fork fields", function () {
  this.timeout(30000);

  it("takes the source's dingword matching mode only when the target has none", async function () {
    await resetDatabase("merge dingwordsOpenMatch");

    const sourceId = await createUser("source@example.com", "Source");
    const targetId = await createUser("target@example.com", "Target");
    await MeteorUsers.updateAsync(sourceId, {
      $set: { dingwordsOpenMatch: true },
    });

    await runMergeJob(sourceId, targetId);
    assert.isTrue(
      (await MeteorUsers.findOneAsync(targetId))?.dingwordsOpenMatch,
      "An unset target mode is filled from the source",
    );

    const sourceId2 = await createUser("source2@example.com", "Source 2");
    await MeteorUsers.updateAsync(sourceId2, {
      $set: { dingwordsOpenMatch: false },
    });
    await runMergeJob(sourceId2, targetId);
    assert.isTrue(
      (await MeteorUsers.findOneAsync(targetId))?.dingwordsOpenMatch,
      "A target mode that is set wins",
    );
  });

  it("takes the source's board comment setting only when the target has none", async function () {
    await resetDatabase("merge boardCommentNotifications");

    const sourceId = await createUser("source@example.com", "Source");
    const targetId = await createUser("target@example.com", "Target");
    await MeteorUsers.updateAsync(sourceId, {
      $set: { boardCommentNotifications: false },
    });
    await runMergeJob(sourceId, targetId);
    assert.isFalse(
      (await MeteorUsers.findOneAsync(targetId))?.boardCommentNotifications,
      "An unset target setting is filled from the source",
    );

    const sourceId2 = await createUser("source2@example.com", "Source 2");
    await MeteorUsers.updateAsync(sourceId2, {
      $set: { boardCommentNotifications: true },
    });
    await runMergeJob(sourceId2, targetId);
    assert.isFalse(
      (await MeteorUsers.findOneAsync(targetId))?.boardCommentNotifications,
      "A target setting that is set wins",
    );
  });

  it("unions per-puzzle dingword mutes", async function () {
    await resetDatabase("merge suppressedDingwords");

    const sourceId = await createUser("source@example.com", "Source");
    const targetId = await createUser("target@example.com", "Target");
    const hunt1 = Random.id();
    const hunt2 = Random.id();
    const puzzle1 = Random.id();
    const puzzle2 = Random.id();
    const puzzle3 = Random.id();
    await MeteorUsers.updateAsync(sourceId, {
      $set: {
        suppressedDingwords: {
          [hunt1]: { [puzzle1]: ["foo", "bar"], [puzzle2]: ["__ALL__"] },
        },
      },
    });
    await MeteorUsers.updateAsync(targetId, {
      $set: {
        suppressedDingwords: {
          [hunt1]: { [puzzle1]: ["bar", "baz"] },
          [hunt2]: { [puzzle3]: ["qux"] },
        },
      },
    });

    await runMergeJob(sourceId, targetId);

    const suppressed = (await MeteorUsers.findOneAsync(targetId))
      ?.suppressedDingwords;
    assert.sameMembers(suppressed?.[hunt1]?.[puzzle1] ?? [], [
      "foo",
      "bar",
      "baz",
    ]);
    assert.deepEqual(suppressed?.[hunt1]?.[puzzle2], ["__ALL__"]);
    assert.deepEqual(suppressed?.[hunt2]?.[puzzle3], ["qux"]);
  });

  it("reassigns interest votes, dropping one that would duplicate the target's", async function () {
    await resetDatabase("merge puzzle interests");

    const sourceId = await createUser("source@example.com", "Source");
    const targetId = await createUser("target@example.com", "Target");

    const huntId = Random.id();
    const contestedPuzzle = Random.id();
    const otherPuzzle = Random.id();
    const now = new Date();

    // The voter is createdBy, which is in the unique index with the puzzle
    const interestFields = (userId: string, puzzle: string) => ({
      _id: Random.id(),
      hunt: huntId,
      puzzle,
      score: 1,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    });
    const raw = PuzzleInterests.collection.rawCollection();
    await raw.insertOne(interestFields(sourceId, contestedPuzzle));
    await raw.insertOne(interestFields(targetId, contestedPuzzle));
    await raw.insertOne(interestFields(sourceId, otherPuzzle));

    await runMergeJob(sourceId, targetId);

    const contested = await raw.find({ puzzle: contestedPuzzle }).toArray();
    assert.equal(contested.length, 1, "The duplicate vote should be dropped");
    assert.equal(contested[0]!.createdBy, targetId);

    const other = await raw.find({ puzzle: otherPuzzle }).toArray();
    assert.equal(other.length, 1);
    assert.equal(other[0]!.createdBy, targetId);
    assert.equal(other[0]!.updatedBy, targetId);
  });

  it("moves who resolved a board comment thread to the target", async function () {
    await resetDatabase("merge comment resolvedBy");

    const sourceId = await createUser("source@example.com", "Source");
    const targetId = await createUser("target@example.com", "Target");
    const messageId = await ChatMessages.insertAsync({
      hunt: Random.id(),
      puzzle: Random.id(),
      content: { type: "message", children: [{ text: "a comment" }] },
      timestamp: new Date(),
      comment: { x: 0, y: 0, resolvedAt: new Date(), resolvedBy: sourceId },
      createdBy: targetId,
    });

    await runMergeJob(sourceId, targetId);
    const message = await ChatMessages.findOneAsync(messageId);
    assert.equal(message?.comment?.resolvedBy, targetId);
  });
});
