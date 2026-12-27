import { check } from "meteor/check";
import Settings from "../../lib/models/Settings";
import voiceSamplePassage from "../../methods/voiceSamplePassage";
import { loggedIn } from "../access";
import defineMethod from "./defineMethod";

defineMethod(voiceSamplePassage, {
  access: loggedIn,
  async run() {
    check(this.userId, String);
    const setting = await Settings.findOneAsync({
      name: "voice.samplePassage",
    });
    return setting?.name === "voice.samplePassage" ? setting.value.text : null;
  },
});
