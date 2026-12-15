import isAdmin from "../../lib/isAdmin";
import Bookmarks from "../../lib/models/Bookmarks";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Puzzles from "../../lib/models/Puzzles";
import Tags from "../../lib/models/Tags";
import puzzlesForPuzzleList from "../../lib/publications/puzzlesForPuzzleList";
import definePublication from "./definePublication";

definePublication(puzzlesForPuzzleList, {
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
    return [
      Puzzles[withDeleted ? "findAllowingDeleted" : "find"]({
        hunt: huntId,
      }),
      Tags.find({ hunt: huntId }),
      Bookmarks.find({ hunt: huntId, user: this.userId }),
    ];
  },
});
