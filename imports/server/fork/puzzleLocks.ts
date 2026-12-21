import { Meteor } from "meteor/meteor";
import Hunts from "../../lib/models/Hunts";
import Puzzles from "../../lib/models/Puzzles";
import updatePuzzle from "../../methods/updatePuzzle";
import GlobalHooks from "../GlobalHooks";
import { registerMethodAfterStep, registerMethodGuard } from "./methodGuards";

// Locking and unlocking a puzzle from its edit form, around upstream's
// Puzzles.methods.update

registerMethodGuard(updatePuzzle, async ({ puzzleId, locked }) => {
  if (!locked) return;
  const puzzle = await Puzzles.findOneAllowingDeletedAsync(puzzleId, {
    projection: { hunt: 1 },
  });
  const hunt = puzzle && (await Hunts.findOneAsync(puzzle.hunt));
  if (puzzle && !hunt?.allowUnlockablePuzzles) {
    throw new Meteor.Error(
      400,
      `Hunt ${puzzle.hunt} does not allow locked puzzles`,
    );
  }
});

registerMethodAfterStep(
  updatePuzzle,
  async ([{ puzzleId, locked, lockedSummary }]) => {
    // Omitting `locked` leaves the lock as it was, so callers that don't know
    // about locked puzzles can't unlock one by accident.
    if (locked) {
      const trimmedSummary = lockedSummary?.trim();
      await Puzzles.updateAsync(puzzleId, {
        $set: {
          locked,
          ...(trimmedSummary ? { lockedSummary: trimmedSummary } : {}),
        },
        ...(trimmedSummary ? {} : { $unset: { lockedSummary: "" } }),
      });
      return;
    }
    if (locked === false) {
      // Unlocking clears the lock only if it's still there, so when two
      // unlocks race (this and Puzzles.methods.unlock, say) only the one that
      // clears it announces the puzzle.
      const cleared = await Puzzles.updateAsync(
        { _id: puzzleId, locked: true },
        { $unset: { locked: "", lockedSummary: "" } },
      );
      const puzzle = await Puzzles.findOneAllowingDeletedAsync(puzzleId, {
        projection: { deleted: 1 },
      });
      // Unlocking through the edit form skips the chat announcement that
      // Puzzles.methods.unlock posts, but the puzzle still needs announcing
      // now that it exists. Operators can edit deleted puzzles too, and those
      // stay unannounced.
      if (cleared > 0 && puzzle && !puzzle.deleted) {
        Meteor.defer(() => {
          void GlobalHooks.runPuzzleCreatedHooks(puzzleId);
        });
      }
    }
  },
);
