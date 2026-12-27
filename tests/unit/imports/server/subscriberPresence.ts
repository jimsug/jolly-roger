import { setTimeout as sleep } from "node:timers/promises";
import { Accounts } from "meteor/accounts-base";
import { Random } from "meteor/random";
import { assert } from "chai";
import sinon from "sinon";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Peers from "../../../../imports/lib/models/mediasoup/Peers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import mediasoupMetadataAll from "../../../../imports/lib/publications/mediasoupMetadataAll";
import { PRESENCE_BATCH_MS } from "../../../../imports/server/BatchedPublisher";
import Subscribers from "../../../../imports/server/models/Subscribers";
import serverId from "../../../../imports/server/serverId";
import { sideAcrossTabs } from "../../../../imports/server/subscribers";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import StubSubscription, {
  publishHandler,
} from "../../../lib/StubSubscription";
import waitForAssertion from "../../../lib/waitForAssertion";
import withWriteFence from "../../../lib/withWriteFence";

describe("subscriber presence", function () {
  this.timeout(30000);

  let huntId: string;
  let memberId: string;
  let outsiderId: string;
  let puzzleId: string;
  let topic: string;

  const addSubscriber = (user: string, visible: boolean | string) =>
    Subscribers.insertAsync({
      server: serverId,
      connection: Random.id(),
      user,
      name: topic,
      context: { puzzle: puzzleId, hunt: huntId, visible },
    });

  this.beforeAll(async function () {
    await resetDatabase("subscriber presence");
    memberId = await Accounts.createUserAsync({
      email: "member@example.com",
      password: "password",
    });
    outsiderId = await Accounts.createUserAsync({
      email: "outsider@example.com",
      password: "password",
    });
    huntId = await createTestHunt(memberId, { name: "Presence hunt" });
    await MeteorUsers.updateAsync(memberId, {
      $set: { displayName: "Member", hunts: [huntId] },
    });
    await MeteorUsers.updateAsync(outsiderId, {
      $set: { displayName: "Outsider", hunts: [] },
    });
    puzzleId = await asUser(memberId, () =>
      Puzzles.insertAsync({
        hunt: huntId,
        title: "Presence puzzle",
        tags: [],
        answers: [],
        expectedAnswerCount: 1,
      }),
    );
    topic = `puzzle:${puzzleId}`;
  });

  let subs: StubSubscription[] = [];
  this.afterEach(async function () {
    sinon.restore();
    subs.forEach((sub) => sub.stop());
    subs = [];
    await Subscribers.removeAsync({});
    await Peers.removeAsync({});
  });

  const stub = (userId: string | null) => {
    const sub = new StubSubscription(userId);
    subs.push(sub);
    return sub;
  };

  // Changes after the first snapshot go out batched, so allow a few batches
  // for one to land
  const liveChangeTimeout = PRESENCE_BATCH_MS * 5;

  describe("subscribers.inc", function () {
    it("only records a hunt member on a puzzle that exists", async function () {
      const context = { visible: true };
      for (const name of [
        "puzzle:__proto__",
        "puzzle:constructor",
        `${topic}x`,
        `puzzle:${Random.id()}`,
        "operators",
      ]) {
        await publishHandler("subscribers.inc").call(
          stub(memberId),
          name,
          context,
        );
      }
      await publishHandler("subscribers.inc").call(
        stub(outsiderId),
        topic,
        context,
      );
      assert.equal(await Subscribers.find({}).countAsync(), 0);

      // The hunt comes from the puzzle, whatever the client says
      await publishHandler("subscribers.inc").call(stub(memberId), topic, {
        ...context,
        hunt: Random.id(),
      });
      const rows = await Subscribers.find({}).fetchAsync();
      assert.lengthOf(rows, 1);
      assert.equal(rows[0]!.name, topic);
      assert.equal(rows[0]!.context.hunt, huntId);
      assert.equal(rows[0]!.context.puzzle, puzzleId);
    });
  });

  describe("subscribers.fetch", function () {
    it("folds a user's connections into one record", async function () {
      const hiddenId = await addSubscriber(memberId, false);
      await addSubscriber(memberId, true);
      await addSubscriber(outsiderId, "visible");

      const sub = stub(memberId);
      await publishHandler("subscribers.fetch").call(sub, topic);

      const published = sub.published("subscribers");
      assert.sameMembers(
        [...published.keys()],
        [`${topic}:${memberId}`, `${topic}:${outsiderId}`],
      );
      const member = published.get(`${topic}:${memberId}`)!;
      assert.equal(member.name, topic);
      assert.equal(member.user, memberId);
      assert.isTrue(member.visible, "Visible if any connection is visible");
      assert.instanceOf(member.updatedAt, Date);
      assert.isTrue(
        published.get(`${topic}:${outsiderId}`)!.visible,
        'The old string form "visible" still counts',
      );

      // Closing the visible tab leaves the hidden one
      const visibleRow = (
        await Subscribers.find({
          user: memberId,
          "context.visible": true,
        }).fetchAsync()
      )[0]!;
      await withWriteFence(async () => {
        await Subscribers.removeAsync(visibleRow._id);
      });
      await waitForAssertion(() => {
        assert.isFalse(published.get(`${topic}:${memberId}`)!.visible);
      }, liveChangeTimeout);
      assert.deepEqual(
        published.get(`${topic}:${memberId}`)!.updatedAt,
        (await Subscribers.findOneAsync(hiddenId))!.updatedAt,
      );

      // And closing the last one removes the record
      await withWriteFence(async () => {
        await Subscribers.removeAsync(hiddenId);
      });
      await waitForAssertion(() => {
        assert.isFalse(published.has(`${topic}:${memberId}`));
      }, liveChangeTimeout);
    });

    it("publishes nothing to non-members or anonymous subscribers", async function () {
      await addSubscriber(memberId, true);
      for (const userId of [outsiderId, null]) {
        const sub = stub(userId);
        assert.deepEqual(
          await publishHandler("subscribers.fetch").call(sub, topic),
          [],
        );
        assert.equal(sub.published("subscribers").size, 0);
      }
    });
  });

  describe("subscribers.fetchAll", function () {
    it("publishes every subscriber in the hunt to members", async function () {
      await addSubscriber(memberId, true);
      await Subscribers.insertAsync({
        server: serverId,
        connection: Random.id(),
        user: outsiderId,
        name: "operators",
        context: { [huntId]: true },
      });
      await Subscribers.insertAsync({
        server: serverId,
        connection: Random.id(),
        user: outsiderId,
        name: "puzzle:elsewhere",
        context: { hunt: Random.id(), visible: true },
      });

      const sub = stub(memberId);
      await publishHandler("subscribers.fetchAll").call(sub, huntId);
      assert.sameMembers(
        [...sub.published("subscribers").keys()],
        [`${topic}:${memberId}`],
        "Only rows with this hunt in their context are published",
      );
    });

    it("only publishes topics that name a puzzle", async function () {
      await addSubscriber(memberId, true);
      // Inserted directly, past subscribers.inc's own check
      for (const name of ["puzzle:__proto__", "puzzle:constructor", "chat"]) {
        await Subscribers.insertAsync({
          server: serverId,
          connection: Random.id(),
          user: outsiderId,
          name,
          context: { hunt: huntId, visible: true },
        });
      }

      const sub = stub(memberId);
      await publishHandler("subscribers.fetchAll").call(sub, huntId);
      assert.sameMembers(
        [...sub.published("subscribers").keys()],
        [`${topic}:${memberId}`],
      );
    });

    it("sends nothing for someone who comes and goes within a batch", async function () {
      const sub = stub(memberId);
      const added = sinon.spy(sub, "added");
      const removed = sinon.spy(sub, "removed");
      await publishHandler("subscribers.fetchAll").call(sub, huntId);

      await withWriteFence(async () => {
        const id = await addSubscriber(outsiderId, true);
        await Subscribers.removeAsync(id);
      });
      await sleep(PRESENCE_BATCH_MS * 1.5);
      assert.equal(added.callCount, 0);
      assert.equal(removed.callCount, 0);
    });

    it("drops what it was holding when the subscription stops", async function () {
      const sub = stub(memberId);
      const added = sinon.spy(sub, "added");
      await publishHandler("subscribers.fetchAll").call(sub, huntId);

      await withWriteFence(async () => {
        await addSubscriber(outsiderId, true);
      });
      sub.stop();
      await sleep(PRESENCE_BATCH_MS * 1.5);
      assert.equal(added.callCount, 0);
    });

    it("publishes nothing to non-members or anonymous subscribers", async function () {
      await addSubscriber(memberId, true);
      for (const userId of [outsiderId, null]) {
        const sub = stub(userId);
        assert.deepEqual(
          await publishHandler("subscribers.fetchAll").call(sub, huntId),
          [],
        );
        assert.equal(sub.published("subscribers").size, 0);
      }
    });
  });

  describe("Mediasoup.publications.metadataAll", function () {
    it("publishes the hunt's peers to members only", async function () {
      await asUser(memberId, () =>
        Peers.insertAsync({
          createdServer: serverId,
          hunt: huntId,
          call: puzzleId,
          tab: Random.id(),
          initialPeerState: "active",
          muted: false,
          deafened: false,
        }),
      );
      await asUser(memberId, () =>
        Peers.insertAsync({
          createdServer: serverId,
          hunt: Random.id(),
          call: Random.id(),
          tab: Random.id(),
          initialPeerState: "active",
          muted: false,
          deafened: false,
        }),
      );

      const cursor = await publishHandler(mediasoupMetadataAll.name).call(
        stub(memberId),
        { huntId },
      );
      const peers = await cursor.fetchAsync();
      assert.lengthOf(peers, 1);
      assert.equal(peers[0].call, puzzleId);
      assert.equal(peers[0].createdBy, memberId);
      assert.sameMembers(
        Object.keys(peers[0]),
        ["_id", "hunt", "call", "createdBy", "deleted"],
        "Only what the solver column needs; a peer's tab id stays private",
      );

      // Refused access reads as an empty result
      for (const userId of [outsiderId, null]) {
        assert.deepEqual(
          await publishHandler(mediasoupMetadataAll.name).call(stub(userId), {
            huntId,
          }),
          [],
        );
      }
    });
  });
});

describe("which side of a puzzle someone is on", function () {
  const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));
  const tab = (
    side: "sheet" | "board" | undefined,
    seconds: number,
    { visible = true, focused = false } = {},
  ) => ({ side, updatedAt: at(seconds), visible, focused });

  it("takes the focused tab's side over a visible or newer one", function () {
    assert.equal(
      sideAcrossTabs([
        tab("sheet", 1, { focused: true }),
        tab("board", 5),
        tab("board", 9, { visible: false }),
      ]),
      "sheet",
    );
  });

  it("takes the newest of the visible tabs, else the newest of any", function () {
    assert.equal(sideAcrossTabs([tab("sheet", 1), tab("board", 5)]), "board");
    assert.equal(
      sideAcrossTabs([
        tab("sheet", 7, { visible: false }),
        tab("board", 5, { visible: false }),
      ]),
      "sheet",
    );
  });

  it("has nothing to say on a puzzle without a board", function () {
    assert.isUndefined(sideAcrossTabs([tab(undefined, 1), tab(undefined, 2)]));
    assert.isUndefined(sideAcrossTabs([]));
  });
});
