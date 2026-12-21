import { Meteor } from "meteor/meteor";
import { Random } from "meteor/random";
import { assert } from "chai";
import { z } from "zod";
import {
  createdTimestamp,
  updatedTimestamp,
} from "../../../../imports/lib/typedModel/customTypes";
import {
  normalizeIndexOptions,
  normalizeIndexSpecification,
} from "../../../../imports/lib/typedModel/indexes";
import Model, {
  resetClock,
  setClock,
} from "../../../../imports/lib/typedModel/Model";
import attachSchema from "../../../../imports/server/attachSchema";
import withWriteFence from "../../../lib/withWriteFence";

// The fork's additions to Model: bulk inserts and index options

const testModels: Set<Model<any>> = new Set();

async function createTestModel<T extends z.ZodType>(
  schema: T,
): Promise<Model<T>> {
  const collectionName = `test_schema_${Random.id()}`;
  const model = new Model(collectionName, schema);
  await attachSchema(model.schema, model.collection as any);
  testModels.add(model);
  return model;
}

describe("Model (fork additions)", function () {
  this.afterAll(async function () {
    for (const model of testModels) {
      await model.collection.dropCollectionAsync();
    }
    testModels.clear();
  });

  describe("insertManyAsync", function () {
    const schema = z.object({
      createdAt: createdTimestamp,
      updatedAt: updatedTimestamp,
    });
    let model: Model<typeof schema>;
    this.beforeAll(async function () {
      model = await createTestModel(schema);
    });

    this.afterEach(function () {
      resetClock();
    });

    it("fills in the same fields for a bulk insert", async function () {
      const initialDate = new Date();
      setClock(() => initialDate);

      const ids = await model.insertManyAsync([{}, {}]);
      assert.lengthOf(ids, 2);
      assert.notEqual(ids[0], ids[1]);
      for (const id of ids) {
        const record = (await model.findOneAsync(id))!;
        assert.isOk(record);
        assert.hasAllKeys(record, ["_id", "createdAt", "updatedAt"]);
        assert.deepEqual(record.createdAt, initialDate);
        assert.deepEqual(record.updatedAt, initialDate);
      }

      assert.deepEqual(await model.insertManyAsync([]), []);
    });

    it("tells the invalidation crossbar about a bulk insert", async function () {
      // The raw driver write bypasses Meteor, so observers without an
      // oplog only learn of the rows through this notification
      const notifications: { collection: string }[] = [];
      const originalRefresh = Meteor.refresh;
      Meteor.refresh = async (notification) => {
        notifications.push(notification);
        await originalRefresh(notification);
      };
      try {
        await model.insertManyAsync([{}, {}]);
      } finally {
        Meteor.refresh = originalRefresh;
      }
      assert.deepEqual(notifications, [{ collection: model.name }]);

      notifications.length = 0;
      Meteor.refresh = async (notification) => {
        notifications.push(notification);
        await originalRefresh(notification);
      };
      try {
        await model.insertManyAsync([]);
      } finally {
        Meteor.refresh = originalRefresh;
      }
      assert.isEmpty(notifications, "Nothing was written");
    });

    it("lets a write fence wait for observers to see a bulk insert", async function () {
      // The crossbar notification is what makes an observer register its
      // catch-up with the fence, so once the fence has fired the observer
      // has processed the rows
      const seen: string[] = [];
      const handle = await model
        .find({})
        .observeChangesAsync({ added: (id) => seen.push(id) });
      try {
        seen.length = 0;
        let ids: string[] = [];
        await withWriteFence(async () => {
          ids = await model.insertManyAsync([{}, {}]);
        });
        assert.includeMembers(seen, ids);
      } finally {
        handle.stop();
      }
    });
  });

  describe("indexes", function () {
    const schema = z.object({
      updatedAt: updatedTimestamp,
    });
    let model: Model<typeof schema>;
    this.beforeAll(async function () {
      model = await createTestModel(schema);
    });

    it("carries a TTL through to the index the reconciler creates", async function () {
      model.addIndex({ updatedAt: 1 }, { expireAfterSeconds: 60 });
      const [spec] = model.indexes;
      assert.isDefined(spec);
      assert.equal(spec.name, "updatedAt_1");
      assert.deepEqual(spec.options, [["expireAfterSeconds", 60]]);

      // Create it the way imports/server/indexes.ts does, then read it back
      // the way the reconciler does: the two must agree, or the index would
      // be dropped and recreated on every boot.
      const collection = model.collection.rawCollection();
      await collection.createIndexes([
        {
          key: Object.fromEntries(spec.index),
          name: spec.name,
          ...Object.fromEntries(spec.options),
        },
      ]);
      const existing = (await collection.listIndexes().toArray()).find(
        (idx) => idx.name === spec.name,
      );
      assert.isDefined(existing);
      const { v: _v, key, name: _name, ...options } = existing;
      assert.equal(
        JSON.stringify([
          normalizeIndexSpecification(key),
          normalizeIndexOptions(options),
        ]),
        spec.stringified,
      );
    });
  });
});
