import Migrations from "../../migrations/Migrations";
import runIfLatestBuild from "../../runIfLatestBuild";
import "./all";
import ForkMigrations from "./ForkMigrations";
import splitSharedNumbering from "./splitSharedNumbering";

// Imported ahead of ../../migrations-run, so this runs first: split a database
// from before the fork had its own numbering, then upstream's migrations, then
// the fork's. Upstream's own startup hook then finds nothing left to do.
runIfLatestBuild(async () => {
  await splitSharedNumbering();
  await Migrations.migrateToLatest();
  await ForkMigrations.migrateToLatest();
});
