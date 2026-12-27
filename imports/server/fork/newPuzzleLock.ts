import { check, Match } from "meteor/check";
import { Meteor } from "meteor/meteor";
import Hunts from "../../lib/models/Hunts";

// The lock fields a puzzle is created with (see addPuzzle), or undefined for
// an unlocked one. Only hunts that allow unlockable puzzles take them.
export default async function newPuzzleLock(
  huntId: string,
  locked: boolean | undefined,
  lockedSummary: string | undefined,
) {
  check(locked, Match.Optional(Boolean));
  check(lockedSummary, Match.Optional(String));
  if (locked) {
    const hunt = await Hunts.findOneAsync(huntId);
    if (!hunt?.allowUnlockablePuzzles) {
      throw new Meteor.Error(
        400,
        `Hunt ${huntId} does not allow locked puzzles`,
      );
    }
  }
  const trimmedSummary = lockedSummary?.trim();
  return locked
    ? ({
        locked: true,
        ...(trimmedSummary ? { lockedSummary: trimmedSummary } : {}),
      } as const)
    : undefined;
}
