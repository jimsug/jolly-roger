import ChatMessages from "../../lib/models/ChatMessages";
import ChatNotifications from "../../lib/models/ChatNotifications";
import Documents from "../../lib/models/Documents";

// Indexes the fork needs on upstream's models, reconciled at startup with
// upstream's own (../indexes)
ChatNotifications.addIndex(
  { thread: 1 },
  { partialFilterExpression: { thread: { $exists: true } } },
);
Documents.addIndex({ hunt: 1, provider: 1 });

// The puzzle history publications read everything a user sent or was
// mentioned in across their hunts. A per-user scan gets its own index only
// where writes come at human pace, as chat's do: call and document activity
// ride their hunt indexes, and Guesses is small enough not to need one.
ChatMessages.addIndex({ hunt: 1, sender: 1 });
ChatMessages.addIndex({ hunt: 1, "content.children.userId": 1 });
ChatMessages.addIndex(
  { thread: 1 },
  { partialFilterExpression: { thread: { $exists: true } } },
);
ChatMessages.addIndex(
  { puzzle: 1, "comment.node": 1 },
  { partialFilterExpression: { comment: { $exists: true } } },
);
