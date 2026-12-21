import { Accounts } from "meteor/accounts-base";
import { assert } from "chai";
import {
  normalizeDingwordText,
  SUPPRESS_ALL_DINGWORDS,
} from "../../../../imports/lib/fork/dingwordMatch";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import findDingwordRecipients from "../../../../imports/server/findDingwordRecipients";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";

describe("findDingwordRecipients", function () {
  this.timeout(30000);

  let huntId: string;
  let otherHuntId: string;
  let aliceId: string;
  let bobId: string;
  let outsiderId: string;
  const puzzleId = "puzzle1";

  const newUser = async (
    email: string,
    hunts: string[],
    dingwords: string[],
    extra: Record<string, unknown> = {},
  ) => {
    const userId = await Accounts.createUserAsync({
      email,
      password: "password",
    });
    await MeteorUsers.updateAsync(userId, {
      $set: { displayName: email, hunts, dingwords, ...extra },
    });
    return userId;
  };

  const find = (
    text: string,
    rest: { exclude?: string[]; extraFilter?: object } = {},
  ) =>
    findDingwordRecipients({
      hunt: huntId,
      puzzle: puzzleId,
      normalizedText: normalizeDingwordText(text),
      ...rest,
    });

  this.beforeAll(async function () {
    await resetDatabase("findDingwordRecipients");
    const creator = await Accounts.createUserAsync({
      email: "creator@example.com",
      password: "password",
    });
    huntId = await createTestHunt(creator);
    otherHuntId = await createTestHunt(creator, { name: "Other hunt" });
    aliceId = await newUser(
      "alice@example.com",
      [huntId],
      ["semaphore", "flag"],
    );
    bobId = await newUser("bob@example.com", [huntId], ["semaphore"], {
      isOffsite: true,
    });
    outsiderId = await newUser("out@example.com", [otherHuntId], ["semaphore"]);
  });

  this.beforeEach(async function () {
    await MeteorUsers.updateAsync(
      { _id: { $in: [aliceId, bobId] } },
      { $unset: { suppressedDingwords: "" } },
      { multi: true },
    );
  });

  it("finds hunt members with matching words, and which words", async function () {
    const found = await find("Looks like semaphore on a flag");
    assert.sameMembers([...found.keys()], [aliceId, bobId]);
    assert.sameMembers(found.get(aliceId)!, ["semaphore", "flag"]);
    assert.sameMembers(found.get(bobId)!, ["semaphore"]);
    assert.isFalse(found.has(outsiderId));
  });

  it("leaves out excluded users", async function () {
    const found = await find("semaphore", { exclude: [aliceId] });
    assert.sameMembers([...found.keys()], [bobId]);
  });

  it("narrows to extraFilter", async function () {
    const found = await find("semaphore", { extraFilter: { isOffsite: true } });
    assert.sameMembers([...found.keys()], [bobId]);
  });

  it("drops words muted on this puzzle, and everyone who muted all", async function () {
    await MeteorUsers.updateAsync(aliceId, {
      $set: { suppressedDingwords: { [huntId]: { [puzzleId]: ["flag"] } } },
    });
    await MeteorUsers.updateAsync(bobId, {
      $set: {
        suppressedDingwords: {
          [huntId]: { [puzzleId]: [SUPPRESS_ALL_DINGWORDS] },
        },
      },
    });
    const found = await find("semaphore on a flag");
    assert.sameMembers([...found.keys()], [aliceId]);
    assert.sameMembers(found.get(aliceId)!, ["semaphore"]);
  });

  it("ignores mutes on other puzzles", async function () {
    await MeteorUsers.updateAsync(aliceId, {
      $set: { suppressedDingwords: { [huntId]: { other: ["flag"] } } },
    });
    const found = await find("flag");
    assert.sameMembers(found.get(aliceId)!, ["flag"]);
  });
});
