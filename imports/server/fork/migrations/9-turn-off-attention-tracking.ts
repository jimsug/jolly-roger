import { GLOBAL_SCOPE } from "../../../lib/isAdmin";
import FeatureFlags from "../../../lib/models/FeatureFlags";
import MeteorUsers from "../../../lib/models/MeteorUsers";
import ForkMigrations from "./ForkMigrations";

// Upstream's attention tracking (reporting from every tab, and the reducer
// that folds the reports into live presence) arrived just before Hunt 2027.
// Nothing reads it yet, so it starts switched off on the fork's existing
// servers; the Setup page's circuit breakers turn it on. Flags already set
// either way are left alone. A flag records who set it, so the first admin
// sets these; a database without one is a fresh install and keeps upstream's
// default.
ForkMigrations.add({
  version: 9,
  name: "Switch attention tracking off on existing servers",
  async up() {
    const admin = await MeteorUsers.findOneAsync(
      { [`roles.${GLOBAL_SCOPE}`]: "admin" },
      { sort: { createdAt: 1 } },
    );
    if (!admin) {
      return;
    }
    for (const name of [
      "disable.attention_reporting",
      "disable.attention_reducer",
    ] as const) {
      if (!(await FeatureFlags.findOneAllowingDeletedAsync({ name }))) {
        await FeatureFlags.insertAsync({
          name,
          type: "on",
          createdBy: admin._id,
        });
      }
    }
  },
});
