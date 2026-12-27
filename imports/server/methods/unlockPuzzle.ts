import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import type { Mongo } from "meteor/mongo";
import i18n from "i18next";
import Logger from "../../Logger";
import { userMayWritePuzzlesForHunt } from "../../lib/fork/permissions";
import Hunts from "../../lib/models/Hunts";
import MeteorUsers from "../../lib/models/MeteorUsers";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles from "../../lib/models/Puzzles";
import { Url } from "../../lib/typedModel/regexes";
import unlockPuzzle from "../../methods/unlockPuzzle";
import { loggedIn } from "../access";
import assertNotWhiteboardPuzzle from "../assertNotWhiteboardPuzzle";
import sendChatMessageWithThreads from "../fork/chat/sendChatMessageWithThreads";
import GlobalHooks from "../GlobalHooks";
import { serverLanguage } from "../lang";
import defineMethod from "./defineMethod";

defineMethod(unlockPuzzle, {
  access: loggedIn,
  async run({ puzzleId, url }) {
    check(this.userId, String);
    await assertNotWhiteboardPuzzle(puzzleId);

    const puzzle = await Puzzles.findOneAsync(puzzleId);
    if (!puzzle) {
      throw new Meteor.Error(404, "Unknown puzzle id");
    }

    const hunt = await Hunts.findOneAsync(puzzle.hunt);
    if (!hunt) {
      throw new Meteor.Error(404, "Unknown hunt id");
    }

    if (
      !userMayWritePuzzlesForHunt(
        await MeteorUsers.findOneAsync(this.userId),
        hunt,
      )
    ) {
      throw new Meteor.Error(
        401,
        `User ${this.userId} may not unlock puzzles from hunt ${puzzle.hunt}`,
      );
    }

    if (!puzzle.locked) {
      return;
    }

    const trimmedUrl = url?.trim();
    // The schema would reject it anyway, but as an opaque 500 rather than
    // something the unlock modal can show.
    if (trimmedUrl && !Url.test(trimmedUrl)) {
      throw new Meteor.Error(400, "Puzzle URL must be a valid URL");
    }
    Logger.info("Unlocking a puzzle", {
      hunt: puzzle.hunt,
      puzzle: puzzleId,
      url: trimmedUrl,
    });

    const update: Mongo.Modifier<PuzzleType> = {
      $unset: { locked: "", lockedSummary: "" },
    };
    if (trimmedUrl) {
      update.$set = { url: trimmedUrl };
    }
    // Only the unlock that clears the lock posts the chat line and announces
    // the puzzle, so two at once (a double click, or two operators) do it
    // once between them.
    const unlocked = await Puzzles.updateAsync(
      { _id: puzzleId, locked: true },
      update,
    );
    if (unlocked === 0) {
      return;
    }

    const message = i18n.t(
      "puzzle.unlock.chatMessage",
      "unlocked this puzzle",
      {
        lng: serverLanguage,
      },
    );
    await sendChatMessageWithThreads({
      puzzleId,
      content: {
        type: "message",
        children: [
          { type: "mention", userId: this.userId },
          { text: ` ${message}` },
        ],
      },
      sender: undefined,
    });

    // The creation hooks were skipped while the puzzle was locked, so this is
    // when the puzzle gets announced.
    Meteor.defer(() => {
      void GlobalHooks.runPuzzleCreatedHooks(puzzleId);
    });
  },
});
