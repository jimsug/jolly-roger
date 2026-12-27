import { Accounts } from "meteor/accounts-base";
import { Meteor } from "meteor/meteor";
import z from "zod";
import MeteorUsers from "../../imports/lib/models/MeteorUsers";
import TypedMethod from "../../imports/methods/TypedMethod";

// Test-only helper to create a (non-admin) user without going through the
// invitation flow.
const createTestUser = new TypedMethod(
  "test.methods.createUser",
  z.tuple([
    z.strictObject({
      email: z.string(),
      password: z.string(),
      displayName: z.string(),
    }),
  ]),
  z.string(),
);

if (Meteor.isServer) {
  const { anyone }: typeof import("../../imports/server/access") =
    require("../../imports/server/access");
  const defineMethod: typeof import("../../imports/server/methods/defineMethod").default =
    require("../../imports/server/methods/defineMethod").default;

  defineMethod(createTestUser, {
    access: anyone,
    async run({ email, password, displayName }) {
      if (!Meteor.isAppTest) {
        throw new Meteor.Error(500, "This code must not run in production");
      }

      const userId = await Accounts.createUserAsync({ email, password });
      await MeteorUsers.updateAsync(userId, { $set: { displayName } });
      return userId;
    },
  });
}

export default createTestUser;
