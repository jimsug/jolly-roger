import Settings from "../../lib/models/Settings";
import tagSynonymsForHuntApp from "../../lib/publications/tagSynonymsForHuntApp";
import { loggedIn } from "../access";
import definePublication from "./definePublication";

definePublication(tagSynonymsForHuntApp, {
  access: loggedIn,
  run() {
    if (!this.userId) {
      return [];
    }

    return Settings.find(
      { name: "tag.synonyms" },
      { projection: { name: 1, value: 1, deleted: 1 } },
    );
  },
});
