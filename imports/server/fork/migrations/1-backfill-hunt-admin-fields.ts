import backfillHuntAdminFields from "../../backfillHuntAdminFields";
import ForkMigrations from "./ForkMigrations";

ForkMigrations.add({
  version: 1,
  name: "Backfill hunt admin fields and drop removed ones",
  async up() {
    await backfillHuntAdminFields();
  },
});
