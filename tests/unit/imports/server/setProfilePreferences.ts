import { Accounts } from "meteor/accounts-base";
import { assert } from "chai";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import setProfilePreferences from "../../../../imports/methods/setProfilePreferences";
import updateProfile from "../../../../imports/methods/updateProfile";
import asUser from "../../../lib/asUser";
import resetDatabase from "../../../lib/resetDatabase";

describe("setProfilePreferences", function () {
  this.timeout(30000);

  let userId: string;

  this.beforeAll(async function () {
    await resetDatabase("setProfilePreferences");
    userId = await Accounts.createUserAsync({
      email: "remote@example.com",
      password: "password",
    });
  });

  const user = () => MeteorUsers.findOneAsync(userId);

  it("saves each preference for the logged-in user, leaving the rest alone", async function () {
    await asUser(userId, () =>
      setProfilePreferences.callPromise({ isOffsite: true }),
    );
    assert.isTrue((await user())?.isOffsite);
    assert.isUndefined((await user())?.dingwordsOpenMatch);

    await asUser(userId, () =>
      setProfilePreferences.callPromise({
        dingwordsOpenMatch: true,
        boardCommentNotifications: false,
      }),
    );
    const after = await user();
    assert.isTrue(after?.isOffsite);
    assert.isTrue(after?.dingwordsOpenMatch);
    assert.isFalse(after?.boardCommentNotifications);

    await asUser(userId, () =>
      setProfilePreferences.callPromise({ isOffsite: false }),
    );
    assert.isFalse((await user())?.isOffsite);
    assert.isTrue((await user())?.dingwordsOpenMatch);
  });

  it("isn't for anyone not logged in", async function () {
    await assert.isRejected(
      setProfilePreferences.callPromise({ isOffsite: true }),
    );
  });

  it("isn't taken by updateProfile any more, so not on the enrolment path either", async function () {
    await assert.isRejected(
      asUser(userId, () =>
        updateProfile.callPromise({
          displayName: "Remote",
          dingwords: [],
          // @ts-expect-error -- not one of its arguments
          isOffsite: true,
        }),
      ),
      /unrecognized_key/,
    );
  });
});
