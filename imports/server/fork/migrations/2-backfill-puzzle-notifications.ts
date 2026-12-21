import backfillPuzzleNotifications from "../../backfillPuzzleNotifications";
import ForkMigrations from "./ForkMigrations";

ForkMigrations.add({
  version: 2,
  name: "Backfill puzzle notification backgrounds and drop className",
  async up() {
    await backfillPuzzleNotifications();
  },
});
