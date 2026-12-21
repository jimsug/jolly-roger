import ChatNotifications from "../../lib/models/ChatNotifications";
import Documents from "../../lib/models/Documents";

// Indexes the fork needs on upstream's models, reconciled at startup with
// upstream's own (../indexes)
ChatNotifications.addIndex(
  { thread: 1 },
  { partialFilterExpression: { thread: { $exists: true } } },
);
Documents.addIndex({ hunt: 1, provider: 1 });
