import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import { assert } from "chai";
import { ZodError } from "zod";
import { GLOBAL_SCOPE } from "../../../../imports/lib/isAdmin";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Settings from "../../../../imports/lib/models/Settings";
import { MAX_VOICE_SAMPLE_PASSAGE_LENGTH } from "../../../../imports/lib/voiceSamplePassage";
import configureVoiceSamplePassage from "../../../../imports/methods/configureVoiceSamplePassage";
import voiceSamplePassage from "../../../../imports/methods/voiceSamplePassage";
import asUser from "../../../lib/asUser";
import resetDatabase from "../../../lib/resetDatabase";

describe("voice sample passage", function () {
  this.timeout(30000);

  let adminId: string;
  let userId: string;

  before(async function () {
    await resetDatabase("voice sample passage");
    adminId = await Accounts.createUserAsync({
      email: "admin@example.com",
      password: "password",
    });
    await MeteorUsers.updateAsync(adminId, {
      $set: { roles: { [GLOBAL_SCOPE]: ["admin"] } },
    });
    userId = await Accounts.createUserAsync({
      email: "user@example.com",
      password: "password",
    });
  });

  beforeEach(async function () {
    await Settings.removeAsync({ name: "voice.samplePassage" });
  });

  const read = () => asUser(userId, () => voiceSamplePassage.callPromise());
  const set = (text: string, as = adminId) =>
    asUser(as, () => configureVoiceSamplePassage.callPromise({ text }));

  it("is the built-in one until an admin sets one, and again once cleared", async function () {
    assert.isNull(await read());
    await set("  Please call Stella.\n  Ask her to bring these things.  ");
    assert.equal(
      await read(),
      "Please call Stella. Ask her to bring these things.",
    );
    await set("   ");
    assert.isNull(await read());
  });

  it("is only for admins, and only so long", async function () {
    try {
      await set("Anything", userId);
      assert.fail("a non-admin set it");
    } catch (error) {
      assert.instanceOf(error, Meteor.Error);
      assert.equal(error.error, 401);
    }
    try {
      await set("x".repeat(MAX_VOICE_SAMPLE_PASSAGE_LENGTH + 1));
      assert.fail("an overlong passage was taken");
    } catch (error) {
      // Called on the server, bad arguments come back as the ZodError,
      // carrying the 400 a client would see
      assert.instanceOf(error, ZodError);
      const { sanitizedError } = error as ZodError & {
        sanitizedError?: Meteor.Error;
      };
      assert.instanceOf(sanitizedError, Meteor.Error);
      assert.equal(sanitizedError.error, 400);
    }
    assert.isNull(await read());
  });
});
