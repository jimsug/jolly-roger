import { Accounts } from "meteor/accounts-base";
import { Random } from "meteor/random";
import { assert } from "chai";
import { SUPPRESS_ALL_DINGWORDS } from "../../../../imports/lib/fork/dingwordMatch";
import FeatureFlags from "../../../../imports/lib/models/FeatureFlags";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import PuzzleNotifications from "../../../../imports/lib/models/PuzzleNotifications";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import Tags from "../../../../imports/lib/models/Tags";
import TagNotificationHooks from "../../../../imports/server/hooks/TagNotificationHooks";
import asUser from "../../../lib/asUser";
import resetDatabase from "../../../lib/resetDatabase";

async function createUser(
  email: string,
  huntId: string,
  dingwords: string[],
  dingwordsOpenMatch = false,
): Promise<string> {
  const userId = await Accounts.createUserAsync({
    email,
    password: "password",
  });
  await MeteorUsers.updateAsync(userId, {
    $set: {
      displayName: email,
      hunts: [huntId],
      dingwords,
      dingwordsOpenMatch,
    },
  });
  return userId;
}

describe("TagNotificationHooks", function () {
  this.timeout(30000);

  const huntId = Random.id();
  let adderId: string;
  let dingedId: string;
  let quietId: string;
  let prefixId: string;
  let openPrefixId: string;
  let elsewhereId: string;
  let puzzleId: string;
  let tagId: string;

  const runHook = (puzzle: string, tag: string) =>
    asUser(adderId, async () => {
      await TagNotificationHooks.onPuzzleTagAdded!(puzzle, tag, adderId);
    });

  this.beforeAll(async function () {
    await resetDatabase("TagNotificationHooks");
    // The adder's dingwords match too, but they shouldn't be told about
    // their own tagging.
    adderId = await createUser("adder@example.com", huntId, ["events"]);
    dingedId = await createUser("dinged@example.com", huntId, ["EVENTS"]);
    quietId = await createUser("quiet@example.com", huntId, ["cryptic"]);
    // "event" only matches "events" for a user who opted into open matching
    prefixId = await createUser("prefix@example.com", huntId, ["event"]);
    openPrefixId = await createUser(
      "open@example.com",
      huntId,
      ["event"],
      true,
    );
    elsewhereId = await createUser("elsewhere@example.com", Random.id(), [
      "events",
    ]);
    await asUser(adderId, async () => {
      tagId = await Tags.insertAsync({ hunt: huntId, name: "group:events" });
      puzzleId = await Puzzles.insertAsync({
        hunt: huntId,
        title: "Opening Ceremony",
        tags: [tagId],
        answers: [],
        expectedAnswerCount: 1,
      });
    });
  });

  this.beforeEach(async function () {
    await PuzzleNotifications.removeAsync({});
    await FeatureFlags.removeAsync({});
  });

  it("notifies hunt members whose dingwords match the tag", async function () {
    await runHook(puzzleId, tagId);

    const notifications = await PuzzleNotifications.find({}).fetchAsync();
    assert.sameMembers(
      notifications.map((n) => n.user),
      [dingedId, openPrefixId],
      "Only the matching members who didn't add the tag should be notified",
    );
    assert.notInclude(
      notifications.map((n) => n.user),
      prefixId,
      "A dingword that is only a prefix of the tag doesn't match by default",
    );
    const notification = notifications.find((n) => n.user === dingedId);
    assert.isDefined(notification);
    assert.equal(notification.hunt, huntId);
    assert.equal(notification.puzzle, puzzleId);
    assert.equal(notification.background, "secondary");
    assert.deepEqual(notification.dingwords, ["EVENTS"]);
    assert.include(notification.content, "Opening Ceremony");
    assert.include(notification.content, "group:events");
    assert.notInclude(
      notifications.map((n) => n.user),
      quietId,
      "A member whose dingwords don't match must not be notified",
    );
    assert.notInclude(
      notifications.map((n) => n.user),
      elsewhereId,
      "Members of other hunts must not be notified",
    );
  });

  it("leaves out words muted on the puzzle, and people who muted all", async function () {
    const mute = (userId: string, words: string[], puzzle = puzzleId) =>
      MeteorUsers.updateAsync(userId, {
        $set: { suppressedDingwords: { [huntId]: { [puzzle]: words } } },
      });
    try {
      await mute(dingedId, ["EVENTS"]);
      await mute(openPrefixId, [SUPPRESS_ALL_DINGWORDS]);
      await runHook(puzzleId, tagId);
      assert.isEmpty(await PuzzleNotifications.find({}).fetchAsync());

      // Mutes on another puzzle don't count
      await mute(dingedId, ["EVENTS"], Random.id());
      await mute(openPrefixId, [SUPPRESS_ALL_DINGWORDS], Random.id());
      await runHook(puzzleId, tagId);
      assert.sameMembers(
        (await PuzzleNotifications.find({}).fetchAsync()).map((n) => n.user),
        [dingedId, openPrefixId],
      );
    } finally {
      await MeteorUsers.updateAsync(
        { _id: { $in: [dingedId, openPrefixId] } },
        { $unset: { suppressedDingwords: "" } },
        { multi: true },
      );
    }
  });

  it("does nothing while dingwords are disabled", async function () {
    await asUser(adderId, () =>
      FeatureFlags.insertAsync({ name: "disable.dingwords", type: "on" }),
    );
    await runHook(puzzleId, tagId);
    assert.equal(await PuzzleNotifications.find({}).countAsync(), 0);
  });

  it("ignores tags and puzzles that no longer exist", async function () {
    await runHook(puzzleId, Random.id());
    await runHook(Random.id(), tagId);
    assert.equal(await PuzzleNotifications.find({}).countAsync(), 0);
  });
});
