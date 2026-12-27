import { check } from "meteor/check";
import MeteorUsers from "../../lib/models/MeteorUsers";
import setVoiceDingwordSettings from "../../methods/setVoiceDingwordSettings";
import { loggedIn } from "../access";
import defineMethod from "./defineMethod";

defineMethod(setVoiceDingwordSettings, {
  access: loggedIn,
  async run(settings) {
    check(this.userId, String);

    const toSet = Object.fromEntries(
      Object.entries(settings).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(toSet).length === 0) {
      return;
    }
    await MeteorUsers.updateAsync(this.userId, { $set: toSet });
  },
});
