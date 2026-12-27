import MeteorUsers from "../../lib/models/MeteorUsers";
import UserStatuses, {
  USER_STATUS_RETENTION_MS,
} from "../../lib/models/UserStatuses";
import userStatusesForHunt from "../../lib/publications/userStatusesForHunt";
import { loggedIn } from "../access";
import BatchedPublisher from "../BatchedPublisher";
import definePublication from "./definePublication";

definePublication(userStatusesForHunt, {
  access: loggedIn,
  async run({ huntId }) {
    if (!this.userId) {
      return [];
    }

    const user = await MeteorUsers.findOneAsync(this.userId);
    if (!user?.hunts?.includes(huntId)) {
      return [];
    }

    // Fixed at subscription time, like the activity publications; the TTL
    // index drops anything older before long anyway
    const cutoff = new Date(Date.now() - USER_STATUS_RETENTION_MS);

    // Every tab shown or hidden, and every bit of puzzle activity, changes a
    // row here for everyone in the hunt, so changes go out batched
    const out = new BatchedPublisher(this);
    const handle = await UserStatuses.find(
      { hunt: huntId, updatedAt: { $gt: cutoff } },
      { projection: { server: 0, connection: 0 } },
    ).observeChangesAsync(
      {
        added: (id, fields) => out.added(UserStatuses.name, id, fields),
        changed: (id, fields) => out.changed(UserStatuses.name, id, fields),
        removed: (id) => out.removed(UserStatuses.name, id),
      },
      // As for a returned cursor: nothing here mutates what it's handed
      { nonMutatingCallbacks: true },
    );
    this.onStop(() => handle.stop());
    out.ready();
    return undefined;
  },
});
