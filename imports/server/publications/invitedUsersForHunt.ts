import isAdmin from "../../lib/isAdmin";
import MeteorUsers from "../../lib/models/MeteorUsers";
import invitedUsersForHunt from "../../lib/publications/invitedUsersForHunt";
import { loggedIn } from "../access";
import findPendingInvitees from "../findPendingInvitees";
import definePublication from "./definePublication";

// One hunt's pending invitees, for its invite page. Admin-only, like
// invitedUsersAll.
definePublication(invitedUsersForHunt, {
  access: loggedIn,
  async run({ huntId }) {
    if (!this.userId) {
      return [];
    }

    if (!isAdmin(await MeteorUsers.findOneAsync(this.userId))) {
      return [];
    }

    return findPendingInvitees(huntId);
  },
});
