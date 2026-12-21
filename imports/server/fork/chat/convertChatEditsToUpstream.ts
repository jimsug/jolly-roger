import ChatMessages from "../../../lib/models/ChatMessages";

// The fork once kept its own record of chat edits and deletes: a deleted
// message kept an empty content and a deletedAt, an edited one only an
// editedAt. Upstream's model, which chat now uses, has a deleted message
// without content and an edited one with edited: true. editedAt stays beside
// it for the time shown on hover. Raw collection with validation bypassed, so
// soft-deleted messages are converted too and a deletedAt the schema no
// longer declares can't get in the way.
export default async function convertChatEditsToUpstream() {
  const raw = ChatMessages.collection.rawCollection();
  await raw.updateMany(
    { deletedAt: { $exists: true } },
    { $unset: { content: "", deletedAt: "", editedAt: "" } },
    { bypassDocumentValidation: true },
  );
  await raw.updateMany(
    { editedAt: { $exists: true }, edited: { $ne: true } },
    { $set: { edited: true } },
    { bypassDocumentValidation: true },
  );
}
