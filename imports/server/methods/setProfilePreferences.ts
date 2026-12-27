import { check } from "meteor/check";
import MeteorUsers from "../../lib/models/MeteorUsers";
import setProfilePreferences from "../../methods/setProfilePreferences";
import { loggedIn } from "../access";
import defineMethod from "./defineMethod";

defineMethod(setProfilePreferences, {
  access: loggedIn,
  async run(preferences) {
    check(this.userId, String);

    const toSet = Object.fromEntries(
      Object.entries(preferences).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(toSet).length === 0) {
      return;
    }
    await MeteorUsers.updateAsync(this.userId, { $set: toSet });
  },
});
