import dropChatMessageAttachments from "../../dropChatMessageAttachments";
import ForkMigrations from "./ForkMigrations";

ForkMigrations.add({
  version: 5,
  name: "Drop attachments and null pin and parent fields from chat messages",
  async up() {
    await dropChatMessageAttachments();
  },
});
