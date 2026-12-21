import { Mongo } from "meteor/mongo";
import type { MigrationControl } from "../../MigrationRegistry";
import MigrationRegistry from "../../MigrationRegistry";

export const FORK_MIGRATIONS_COLLECTION = "jr_fork_migrations";

// The fork's migrations, counted from 1 in their own control record so that
// upstream's keep upstream's numbers. They run after upstream's (see ./index).
const ForkMigrations = new MigrationRegistry({
  collection: new Mongo.Collection<MigrationControl>(
    FORK_MIGRATIONS_COLLECTION,
  ),
});

export default ForkMigrations;
