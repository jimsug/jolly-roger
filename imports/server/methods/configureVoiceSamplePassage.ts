import Settings from "../../lib/models/Settings";
import configureVoiceSamplePassage from "../../methods/configureVoiceSamplePassage";
import { admin } from "../access";
import defineMethod from "./defineMethod";

defineMethod(configureVoiceSamplePassage, {
  access: admin,
  async run({ text }) {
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
