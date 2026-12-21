import { MongoInternals } from "meteor/mongo";
import { assert } from "chai";
import { FORK_MIGRATIONS_COLLECTION } from "../../../../imports/server/fork/migrations/ForkMigrations";
import splitSharedNumbering, {
  splitVersion,
} from "../../../../imports/server/fork/migrations/splitSharedNumbering";
import resetDatabase from "../../../lib/resetDatabase";

type Control = {
  _id: string;
  version: number;
  locked: boolean;
  splitFrom?: number;
};

const controls = (name: string) =>
  MongoInternals.defaultRemoteCollectionDriver().mongo.db.collection<Control>(
    name,
  );
const upstream = () => controls("migrations");
const fork = () => controls(FORK_MIGRATIONS_COLLECTION);

async function setShared(version: number) {
  await upstream().updateOne({ _id: "control" }, { $set: { version } });
  await fork().deleteMany({});
}

describe("splitSharedNumbering", function () {
  describe("splitVersion", function () {
    it("keeps versions from before the fork's first migration upstream's", function () {
      assert.deepEqual(splitVersion(0), { upstream: 0, fork: 0 });
      assert.deepEqual(splitVersion(53), { upstream: 53, fork: 0 });
    });

    it("counts 54 to 61 as the fork's", function () {
      assert.deepEqual(splitVersion(54), { upstream: 53, fork: 1 });
      assert.deepEqual(splitVersion(58), { upstream: 53, fork: 5 });
      assert.deepEqual(splitVersion(61), { upstream: 53, fork: 8 });
    });

    it("counts 62 and 63 as upstream's 54 and 55", function () {
      assert.deepEqual(splitVersion(62), { upstream: 54, fork: 8 });
      assert.deepEqual(splitVersion(63), { upstream: 55, fork: 8 });
    });
  });

  describe("on the database", function () {
    beforeEach(async function () {
      await resetDatabase("splitSharedNumbering");
    });

    it("splits a database at shared version 63", async function () {
      await setShared(63);
      await splitSharedNumbering();

      const up = await upstream().findOne({ _id: "control" });
      const fk = await fork().findOne({ _id: "control" });
      assert.equal(up?.version, 55);
      assert.isFalse(up?.locked);
      assert.equal(fk?.version, 8);
      assert.isUndefined(fk?.splitFrom);
    });

    it("does nothing once split", async function () {
      await setShared(63);
      await splitSharedNumbering();
      await upstream().updateOne({ _id: "control" }, { $set: { version: 60 } });
      await splitSharedNumbering();

      assert.equal((await upstream().findOne({ _id: "control" }))?.version, 60);
      assert.equal((await fork().findOne({ _id: "control" }))?.version, 8);
    });

    it("leaves a database at upstream's own count alone", async function () {
      await setShared(55);
      await splitSharedNumbering();

      assert.equal((await upstream().findOne({ _id: "control" }))?.version, 55);
      assert.isNull(await fork().findOne({ _id: "control" }));
    });

    it("finishes a split that stopped between its two writes", async function () {
      await setShared(63);
      await fork().insertOne({
        _id: "control",
        version: 8,
        locked: false,
        splitFrom: 63,
      });
      await splitSharedNumbering();

      assert.equal((await upstream().findOne({ _id: "control" }))?.version, 55);
      assert.isUndefined((await fork().findOne({ _id: "control" }))?.splitFrom);
    });
  });
});
