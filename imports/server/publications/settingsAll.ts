import Settings from "../../lib/models/Settings";
import settingsAll from "../../lib/publications/settingsAll";
import { admin } from "../access";
import definePublication from "./definePublication";

definePublication(settingsAll, {
  access: admin,
  run() {
    // The board service's shared secret stays on the server. An exclusion
    // goes in fields: a projection would get deleted: 1 added to it and
    // Mongo won't mix the two.
    // oxlint-disable-next-line typescript/no-deprecated -- see above
    return Settings.find({}, { fields: { "value.secret": 0 } });
  },
});
