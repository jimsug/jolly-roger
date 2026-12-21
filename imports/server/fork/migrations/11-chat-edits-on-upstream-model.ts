import convertChatEditsToUpstream from "../chat/convertChatEditsToUpstream";
import ForkMigrations from "./ForkMigrations";

ForkMigrations.add({
  version: 11,
  name: "Move chat edits and deletes onto upstream's model",
  async up() {
    await convertChatEditsToUpstream();
  },
});
