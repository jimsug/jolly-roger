import { Accounts } from "meteor/accounts-base";
import { assert } from "chai";
import sinon from "sinon";
import Logger from "../../../../imports/Logger";
import { GLOBAL_SCOPE } from "../../../../imports/lib/isAdmin";
import type { EditableHuntType } from "../../../../imports/lib/models/Hunts";
import { addUserToRole } from "../../../../imports/lib/permission_stubs";
import createHunt from "../../../../imports/methods/createHunt";
import updateHunt from "../../../../imports/methods/updateHunt";
import GoogleClient from "../../../../imports/server/googleClientRefresher";
import asUser from "../../../lib/asUser";
import resetDatabase from "../../../lib/resetDatabase";
import waitForAssertion from "../../../lib/waitForAssertion";

// createHunt and updateHunt set up the hunt's Drive folder in a deferred task
// that catches its own failures. With Drive unconfigured that task fails, and
// the error it logs has to say which hunt it was for.
describe("hunt folder warnings", function () {
  this.timeout(10000);

  const huntFields: EditableHuntType = {
    name: "Folderless hunt",
    mailingLists: [],
    hasGuessQueue: true,
    allowUnlockablePuzzles: false,
    isArchived: false,
    customLinkEmbed: false,
  };

  let adminId: string;
  let logError: sinon.SinonStub;

  const asAdmin = <T>(fn: () => Promise<T>) => asUser(adminId, fn);

  const createFolderlessHunt = () =>
    asAdmin(() => createHunt.callPromise({ ...huntFields, initialTags: [] }));
  const waitForError = (message: string, huntId: string) =>
    waitForAssertion(() =>
      assert.isTrue(
        logError.calledWithMatch(message, { hunt: huntId }),
        `Expected "${message}" for hunt ${huntId}`,
      ),
    );

  beforeEach(async function () {
    await resetDatabase("hunt folder warnings");
    assert.isFalse(GoogleClient.ready(), "These tests need Drive unconfigured");
    adminId = await Accounts.createUserAsync({
      email: "admin@example.com",
      password: "password",
    });
    await addUserToRole(adminId, GLOBAL_SCOPE, "admin");
    logError = sinon.stub(Logger, "error");
  });

  afterEach(function () {
    logError.restore();
  });

  it("logs a failed setup against the new hunt", async function () {
    const huntId = await createFolderlessHunt();
    await waitForError("Error setting up new hunt", huntId);
  });

  it("logs a failed folder rename against the hunt", async function () {
    const huntId = await createFolderlessHunt();
    await waitForError("Error setting up new hunt", huntId);

    await asAdmin(() =>
      updateHunt.callPromise({
        huntId,
        value: { ...huntFields, name: "Renamed hunt" },
      }),
    );
    await waitForError("Error syncing updated hunt", huntId);
  });
});
