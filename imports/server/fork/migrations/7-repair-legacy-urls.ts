import repairLegacyUrls from "../../repairLegacyUrls";
import ForkMigrations from "./ForkMigrations";

ForkMigrations.add({
  version: 7,
  name: "Repair or clear URLs the schema's Url pattern rejects",
  async up() {
    await repairLegacyUrls();
  },
});
