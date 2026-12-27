import isAdmin from "../../lib/isAdmin";
import Bookmarks from "../../lib/models/Bookmarks";
import Puzzles from "../../lib/models/Puzzles";
import Tags from "../../lib/models/Tags";
import puzzlesForPuzzleList from "../../lib/publications/puzzlesForPuzzleList";
import { huntMember } from "../access";
import definePublication from "./definePublication";

definePublication(puzzlesForPuzzleList, {
  access: huntMember,
  run({ huntId, includeDeleted = false }, { user }) {
    // Deleted puzzles go to global admins only, whatever the client asks for
    const withDeleted = includeDeleted && isAdmin(user);
    return [
      Puzzles[withDeleted ? "findAllowingDeleted" : "find"]({
        hunt: huntId,
      }),
      Tags.find({ hunt: huntId }),
      Bookmarks.find({ hunt: huntId, user: user._id }),
    ];
  },
});
