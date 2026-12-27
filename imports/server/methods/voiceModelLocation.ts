import { check } from "meteor/check";
import voiceModelLocation from "../../methods/voiceModelLocation";
import { loggedIn } from "../access";
import voiceModelBaseUrl from "../voiceModelBaseUrl";
import defineMethod from "./defineMethod";

defineMethod(voiceModelLocation, {
  access: loggedIn,
  async run() {
    check(this.userId, String);
    const baseUrl = await voiceModelBaseUrl();
    return baseUrl ? { baseUrl } : null;
  },
});
