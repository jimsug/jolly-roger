import isAdmin from "../../lib/isAdmin";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Puzzles from "../../lib/models/Puzzles";
import puzzlesForHunt from "../../lib/publications/puzzlesForHunt";
import definePublication from "./definePublication";

definePublication(puzzlesForHunt, {
  async run({ huntId, includeDeleted = false }) {
    if (!this.userId) {
      return [];
    }

    const user = await MeteorUsers.findOneAsync(this.userId);
    if (!user?.hunts?.includes(huntId)) {
      return [];
    }

    // Deleted puzzles go to global admins only, whatever the client asks for
    const withDeleted = includeDeleted && isAdmin(user);
    return Puzzles[withDeleted ? "findAllowingDeleted" : "find"]({
      hunt: huntId,
    });
  },
});
