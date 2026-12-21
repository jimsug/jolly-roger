import { Random } from "meteor/random";
import { assert } from "chai";
import Hunts from "../../../../imports/lib/models/Hunts";
import {
  convertDefaultRoles,
  PERMISSIONS_AT_MIGRATION,
  permissionsForEveryoneOperates,
} from "../../../../imports/server/fork/migrations/10-default-roles-to-custom-permissions";
import resetDatabase from "../../../lib/resetDatabase";

const raw = () => Hunts.collection.rawCollection();

async function insertHunt(fields: Record<string, unknown>) {
  const _id = Random.id();
  await raw().insertOne(
    {
      _id,
      name: "Hunt",
      mailingLists: [],
      hasGuessQueue: true,
      allowUnlockablePuzzles: false,
      isArchived: false,
      customLinkEmbed: false,
      deleted: false,
      createdAt: new Date(),
      createdBy: Random.id(),
      updatedAt: new Date(),
      ...fields,
    },
    { bypassDocumentValidation: true },
  );
  return _id;
}

describe("fork migration 10: default roles to custom permissions", function () {
  describe("permissionsForEveryoneOperates", function () {
    it("lets members do what operators could, bar managing operators", function () {
      const result = permissionsForEveryoneOperates(PERMISSIONS_AT_MIGRATION);
      assert.equal(result.editPuzzles, "member");
      assert.equal(result.deletePuzzles, "member");
      assert.equal(result.operateGuessQueue, "member");
      assert.equal(result.sendAnnouncements, "member");
      assert.equal(result.manageOperators, "operator");
      assert.equal(result.inviteUsers, "hunt_owner");
      assert.equal(result.purgeHunt, "hunt_owner");
    });
  });

  describe("on the database", function () {
    before(async function () {
      await resetDatabase("fork migration 10");
    });

    it("converts and clears every hunt's default roles", async function () {
      const everyone = await insertHunt({ defaultRoles: ["operator"] });
      const nobody = await insertHunt({ defaultRoles: [] });
      const custom = await insertHunt({
        defaultRoles: ["operator"],
        customPermissions: {
          ...PERMISSIONS_AT_MIGRATION,
          inviteUsers: "member",
          deletePuzzles: "hunt_owner",
        },
      });
      const deleted = await insertHunt({
        defaultRoles: ["operator"],
        deleted: true,
      });

      await convertDefaultRoles();

      const byId = (id: string) => raw().findOne({ _id: id });
      const e = await byId(everyone);
      assert.notProperty(e, "defaultRoles");
      assert.deepEqual(
        e?.customPermissions,
        permissionsForEveryoneOperates(PERMISSIONS_AT_MIGRATION),
      );

      const n = await byId(nobody);
      assert.notProperty(n, "defaultRoles");
      assert.notProperty(n, "customPermissions");

      const c = await byId(custom);
      assert.equal(c?.customPermissions?.inviteUsers, "member");
      assert.equal(c?.customPermissions?.deletePuzzles, "hunt_owner");
      assert.equal(c?.customPermissions?.editPuzzles, "member");
      assert.equal(c?.customPermissions?.manageOperators, "operator");

      const d = await byId(deleted);
      assert.notProperty(d, "defaultRoles");
      assert.equal(d?.customPermissions?.editPuzzles, "member");
    });
  });
});
