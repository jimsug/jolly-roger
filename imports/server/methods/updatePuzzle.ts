import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import type { Mongo } from "meteor/mongo";
import Logger from "../../Logger";
import Hunts from "../../lib/models/Hunts";
import MeteorUsers from "../../lib/models/MeteorUsers";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles from "../../lib/models/Puzzles";
import { checkUserHasPermissionForAction } from "../../lib/permission_stubs";
import updatePuzzle from "../../methods/updatePuzzle";
import getOrCreateTagsByName from "../fork/getOrCreateTagsByName";
import GlobalHooks from "../GlobalHooks";
import { ensureDocument, puzzleDocumentName, renameDocument } from "../gdrive";
import defineMethod from "./defineMethod";

defineMethod(updatePuzzle, {
  async run({
    puzzleId,
    title,
    url,
    tags,
    expectedAnswerCount,
    completedWithNoAnswer,
  }) {
    check(this.userId, String);

    const oldPuzzle = await Puzzles.findOneAllowingDeletedAsync(puzzleId);
    if (!oldPuzzle) {
      throw new Meteor.Error(404, "Unknown puzzle id");
    }
    const hunt = await Hunts.findOneAsync(oldPuzzle.hunt);
    checkUserHasPermissionForAction(
      await MeteorUsers.findOneAsync(this.userId),
      hunt,
      "editPuzzles",
    );

    // Look up each tag by name and map them to tag IDs.
    const tagIds = await getOrCreateTagsByName(oldPuzzle.hunt, tags);

    Logger.info("Updating a puzzle", {
      hunt: oldPuzzle.hunt,
      puzzle: puzzleId,
      title,
      expectedAnswerCount,
      completedWithNoAnswer,
    });

    const update: Mongo.Modifier<PuzzleType> = {
      $set: {
        title,
        expectedAnswerCount,
        tags: tagIds,
      },
    };
    if (url) {
      update.$set = { ...update.$set, url };
    } else {
      update.$unset = { ...update.$unset, url: "" };
    }
    if (completedWithNoAnswer) {
      update.$set = { ...update.$set, completedWithNoAnswer };
    } else {
      update.$unset = { ...update.$unset, completedWithNoAnswer: "" };
    }
    // When the puzzle was solved, as far as the board's feeder order goes
    if (!!completedWithNoAnswer !== !!oldPuzzle.completedWithNoAnswer) {
      update.$set = { ...update.$set, answersUpdatedAt: new Date() };
    }
    await Puzzles.updateAsync(puzzleId, update);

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
