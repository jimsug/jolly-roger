import isAdmin from "../../lib/isAdmin";
import Puzzles from "../../lib/models/Puzzles";
import puzzlesForHunt from "../../lib/publications/puzzlesForHunt";
import { huntMember } from "../access";
import definePublication from "./definePublication";

definePublication(puzzlesForHunt, {
  access: huntMember,
  run({ huntId, includeDeleted = false }, { user }) {
    // Deleted puzzles go to global admins only, whatever the client asks for
    const withDeleted = includeDeleted && isAdmin(user);
    return Puzzles[withDeleted ? "findAllowingDeleted" : "find"]({
      hunt: huntId,
    });
  },
});
