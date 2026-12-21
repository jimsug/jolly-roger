import FeatureFlags from "../../../lib/models/FeatureFlags";
import ForkMigrations from "./ForkMigrations";

// The whiteboard moved to the board service, so the in-app board's
// collections and circuit breakers go. Nothing was ever live on it.
const COLLECTIONS = [
  "jr_whiteboards",
  "jr_whiteboard_nodes",
  "jr_whiteboard_edges",
  "jr_whiteboard_versions",
  "jr_whiteboard_version_chunks",
  "jr_whiteboard_presence",
];

ForkMigrations.add({
  version: 8,
  name: "Drop the in-app whiteboard's collections and flags",
  async up() {
    const db = FeatureFlags.collection.rawDatabase();
    const existing = new Set(
      (await db.listCollections({}, { nameOnly: true }).toArray()).map(
        ({ name }) => name,
      ),
    );
    for (const name of COLLECTIONS) {
      if (existing.has(name)) {
        await db.dropCollection(name);
      }
    }
    // Raw, since the schema no longer knows these names
    const flags = FeatureFlags.collection
      .rawDatabase()
      .collection("jr_featureflags");
    await flags.deleteMany({
      name: {
        $in: [
          "disable.whiteboard",
          "disable.whiteboard_live",
          "disable.whiteboard_versions",
        ],
      },
    });
  },
});
