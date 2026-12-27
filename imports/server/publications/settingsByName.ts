import Settings from "../../lib/models/Settings";
import settingsByName from "../../lib/publications/settingsByName";
import { admin } from "../access";
import definePublication from "./definePublication";

definePublication(settingsByName, {
  access: admin,
  run({ name }) {
    // The board service's shared secret stays on the server (fields, not
    // projection, as in settingsAll)
    return Settings.find(
      { name },
      // A projection would get deleted: 1 added and Mongo won't mix the two
      // oxlint-disable-next-line typescript/no-deprecated
      { fields: { "value.secret": 0 } },
    );
  },
});
