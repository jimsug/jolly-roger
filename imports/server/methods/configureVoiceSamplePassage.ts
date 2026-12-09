import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Settings from "../../lib/models/Settings";
import { userMayConfigureAWS } from "../../lib/permission_stubs";
import configureVoiceSamplePassage, {
  ConfigureVoiceSamplePassageArgs,
} from "../../methods/configureVoiceSamplePassage";
import defineMethod from "./defineMethod";
import parseMethodArgs from "./parseMethodArgs";

defineMethod(configureVoiceSamplePassage, {
  validate(arg) {
    return parseMethodArgs(ConfigureVoiceSamplePassageArgs, arg);
  },

  async run({ text }) {
    check(this.userId, String);
    // The same admins who install the voice model
    if (!userMayConfigureAWS(await MeteorUsers.findOneAsync(this.userId))) {
      throw new Meteor.Error(401, "Must be admin to set the voice sample text");
    }
    const passage = text.replaceAll(/\s+/g, " ");
    if (passage) {
      await Settings.upsertAsync(
        { name: "voice.samplePassage" },
        { $set: { value: { text: passage } } },
      );
    } else {
      await Settings.removeAsync({ name: "voice.samplePassage" });
    }
  },
});
