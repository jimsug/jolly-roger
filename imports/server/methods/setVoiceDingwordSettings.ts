import { check } from "meteor/check";
import MeteorUsers from "../../lib/models/MeteorUsers";
import setVoiceDingwordSettings, {
  SetVoiceDingwordSettingsArgs,
} from "../../methods/setVoiceDingwordSettings";
import defineMethod from "./defineMethod";
import parseMethodArgs from "./parseMethodArgs";

defineMethod(setVoiceDingwordSettings, {
  validate(arg) {
    return parseMethodArgs(SetVoiceDingwordSettingsArgs, arg);
  },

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
