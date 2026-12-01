import { Accounts } from "meteor/accounts-base";
import { assert } from "chai";
import Hunts from "../../../../imports/lib/models/Hunts";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import boardPeopleForHunt from "../../../../imports/lib/publications/boardPeopleForHunt";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import StubSubscription, {
  publishHandler,
} from "../../../lib/StubSubscription";
import waitForAssertion from "../../../lib/waitForAssertion";

describe("boardPeopleForHunt", function () {
  const handler = () => publishHandler(boardPeopleForHunt.name);

  let huntId: string;
  let otherHuntId: string;
  let serviceId: string;
  let memberId: string;
  let bothId: string;
  let outsiderId: string;

  const makeUser = async (email: string, displayName: string) => {
    const id = await Accounts.createUserAsync({ email, password: "password" });
    await MeteorUsers.updateAsync(id, { $set: { displayName } });
    return id;
  };

  beforeEach(async function () {
    await resetDatabase("boardPeopleForHunt");
    const creator = await makeUser("creator@example.com", "Creator");
    huntId = await createTestHunt(creator);
    otherHuntId = await createTestHunt(creator);
    serviceId = await makeUser("service@example.com", "Board service");
    memberId = await makeUser("member@example.com", "Member");
    bothId = await makeUser("both@example.com", "Both");
    outsiderId = await makeUser("outsider@example.com", "Outsider");
    await MeteorUsers.updateAsync(serviceId, {
      $set: { serviceAccount: true, hunts: [huntId, otherHuntId] },
    });
    await MeteorUsers.updateAsync(memberId, { $set: { hunts: [huntId] } });
    await MeteorUsers.updateAsync(bothId, {
      $set: {
        hunts: [huntId, otherHuntId],
        discordAccount: { id: "1", username: "both" },
      },
    });
    await MeteorUsers.updateAsync(outsiderId, {
      $set: { hunts: [otherHuntId] },
    });
  });

  const subscribe = async (userId: string, hunt: string) => {
    const sub = new StubSubscription(userId);
    await handler().call(sub, { huntId: hunt });
    return sub;
  };

  it("publishes the hunt's people to the board service, keyed by hunt", async function () {
    const sub = await subscribe(serviceId, huntId);
    try {
      const people = sub.published("board_people");
      assert.sameMembers(
        [...people.keys()],
        [`${huntId}:${memberId}`, `${huntId}:${bothId}`],
        "Members only, and not the service itself",
      );
      assert.deepInclude(people.get(`${huntId}:${bothId}`), {
        hunt: huntId,
        user: bothId,
        displayName: "Both",
        discordAccount: { id: "1", username: "both" },
      });
      assert.notProperty(
        people.get(`${huntId}:${memberId}`),
        "emails",
        "Nothing but the name and avatar fields",
      );
      const hunt = await Hunts.findOneAsync(huntId);
      assert.deepEqual(sub.published("board_hunts").get(huntId), {
        name: hunt!.name,
        allowUnlockablePuzzles: hunt!.allowUnlockablePuzzles,
      });
    } finally {
      await sub.stopAsync();
    }
  });

  it("follows renames, joins and departures", async function () {
    const sub = await subscribe(serviceId, huntId);
    try {
      await MeteorUsers.updateAsync(memberId, {
        $set: { displayName: "Renamed" },
      });
      await MeteorUsers.updateAsync(outsiderId, {
        $set: { hunts: [otherHuntId, huntId] },
      });
      await MeteorUsers.updateAsync(bothId, { $set: { hunts: [otherHuntId] } });
      await waitForAssertion(() => {
        const people = sub.published("board_people");
        assert.equal(
          people.get(`${huntId}:${memberId}`)?.displayName,
          "Renamed",
        );
        assert.isTrue(people.has(`${huntId}:${outsiderId}`));
        assert.isFalse(people.has(`${huntId}:${bothId}`));
      });
    } finally {
      await sub.stopAsync();
    }
  });

  it("publishes nothing to anyone else, or for a hunt the service isn't in", async function () {
    assert.deepEqual(
      await handler().call(new StubSubscription(memberId), { huntId }),
      [],
    );
    assert.deepEqual(
      await handler().call(new StubSubscription(null), { huntId }),
      [],
    );
    await MeteorUsers.updateAsync(serviceId, { $set: { hunts: [huntId] } });
    assert.deepEqual(
      await handler().call(new StubSubscription(serviceId), {
        huntId: otherHuntId,
      }),
      [],
    );
  });
});
