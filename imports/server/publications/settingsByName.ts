import { check, Match } from "meteor/check";
import isAdmin from "../../lib/isAdmin";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Settings, { SettingNames } from "../../lib/models/Settings";
import settingsByName from "../../lib/publications/settingsByName";
import definePublication from "./definePublication";

definePublication(settingsByName, {
  validate(arg) {
    check(arg, { name: Match.OneOf(...SettingNames) });
    return arg;
  },

  async run({ name }) {
    // Only allow admins to pull down Settings.
    if (!this.userId || !isAdmin(await MeteorUsers.findOneAsync(this.userId))) {
      return [];
    }

    // The board service's shared secret stays on the server (fields, not
    // projection, as in settingsAll)
    return Settings.find(
      { name: name as any },
      // A projection would get deleted: 1 added and Mongo won't mix the two
      // oxlint-disable-next-line typescript/no-deprecated
      { fields: { "value.secret": 0 } },
    );
  },
});
