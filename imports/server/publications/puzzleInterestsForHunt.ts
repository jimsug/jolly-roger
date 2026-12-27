import { userMayWritePuzzlesForHunt } from "../../lib/fork/permissions";
import Hunts from "../../lib/models/Hunts";
import MeteorUsers from "../../lib/models/MeteorUsers";
import PuzzleInterests from "../../lib/models/PuzzleInterests";
import puzzleInterestsForHunt from "../../lib/publications/puzzleInterestsForHunt";
import { loggedIn } from "../access";
import definePublication from "./definePublication";

definePublication(puzzleInterestsForHunt, {
  access: loggedIn,
  async run({ huntId, puzzleId }) {
    if (!this.userId) {
      return [];
    }

    const user = await MeteorUsers.findOneAsync(this.userId);
    const hunt = await Hunts.findOneAsync(huntId);
    if (!hunt || !user?.hunts?.includes(huntId)) {
      return [];
    }

    const selector = {
      hunt: huntId,
      ...(puzzleId ? { puzzle: puzzleId } : {}),
    };
    // Operators decide what to unlock, so they see everyone's interest. Other
    // members only see their own.
    if (userMayWritePuzzlesForHunt(user, hunt)) {
      return PuzzleInterests.find(selector);
    }
    return PuzzleInterests.find({ ...selector, createdBy: this.userId });
  },
});
