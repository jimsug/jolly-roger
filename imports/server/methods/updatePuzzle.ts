import { Meteor } from "meteor/meteor";
import Logger from "../../Logger";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles, { EditablePuzzle } from "../../lib/models/Puzzles";
import updatePuzzle from "../../methods/updatePuzzle";
import { huntAction, loggedIn } from "../access";
import getOrCreateTagsByName from "../fork/getOrCreateTagsByName";
import GlobalHooks from "../GlobalHooks";
import { ensureDocument, puzzleDocumentName, renameDocument } from "../gdrive";
import defineMethod from "./defineMethod";

defineMethod(updatePuzzle, {
  async access(maybeUser, { puzzleId }) {
    const { user } = loggedIn(maybeUser);
    const puzzle = await Puzzles.findOneAllowingDeletedAsync(puzzleId);
    if (!puzzle) {
      throw new Meteor.Error(404, "Unknown puzzle id");
    }
    await huntAction("editPuzzles")(user, { huntId: puzzle.hunt });
    return { user, puzzle };
  },
  async run({ puzzleId, tags, ...value }, { puzzle: oldPuzzle }) {
    const { title, expectedAnswerCount, completedWithNoAnswer } = value;

    // Look up each tag by name and map them to tag IDs.
    const tagIds = await getOrCreateTagsByName(oldPuzzle.hunt, tags);

    Logger.info("Updating a puzzle", {
      hunt: oldPuzzle.hunt,
      puzzle: puzzleId,
      title,
      expectedAnswerCount,
      completedWithNoAnswer,
    });

    // $set will not remove keys from a document, so any editable field that the
    // caller left out has to go in $unset instead.
    const toSet: { [key in keyof PuzzleType]?: any } = {
      tags: tagIds,
    };
    const toUnset: { [key in keyof PuzzleType]?: "" } = {};
    Object.keys(EditablePuzzle.shape).forEach((key: string) => {
      const typedKey = key as keyof typeof EditablePuzzle.shape;
      if (value[typedKey] === undefined) {
        toUnset[typedKey] = "";
      } else {
        toSet[typedKey] = value[typedKey];
      }
    });
    // When the puzzle was solved, as far as the board's feeder order goes
    if (!!completedWithNoAnswer !== !!oldPuzzle.completedWithNoAnswer) {
      toSet.answersUpdatedAt = new Date();
    }
    await Puzzles.updateAsync(puzzleId, { $set: toSet, $unset: toUnset });

    // Run any puzzle update hooks
    Meteor.defer(() => {
      void GlobalHooks.runPuzzleUpdatedHooks(puzzleId, oldPuzzle);
    });

    if (oldPuzzle.title !== title) {
      Meteor.defer(() => {
        (async () => {
          const doc = await ensureDocument({
            _id: puzzleId,
            title,
            hunt: oldPuzzle.hunt,
          });
          await renameDocument(doc.value.id, await puzzleDocumentName(title));
        })().catch((error) => {
          Logger.error("Error renaming puzzle document", {
            puzzle: puzzleId,
            error,
          });
        });
      });
    }
  },
});
