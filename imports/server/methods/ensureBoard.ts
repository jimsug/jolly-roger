import { check, Match } from "meteor/check";
import { Meteor } from "meteor/meteor";
import i18n from "i18next";
import { contentFromMessage } from "../../lib/models/ChatMessages";
import Hunts from "../../lib/models/Hunts";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Puzzles from "../../lib/models/Puzzles";
import { userMayWritePuzzlesForHunt } from "../../lib/permission_stubs";
import ensureBoardMethod from "../../methods/ensureBoard";
import assertNotWhiteboardPuzzle from "../assertNotWhiteboardPuzzle";
import { boardScope, ensureBoard, findBoard } from "../board";
import { serverLanguage } from "../lang";
import sendChatMessageInternal from "../sendChatMessageInternal";
import defineMethod from "./defineMethod";

defineMethod(ensureBoardMethod, {
  validate(arg) {
    check(arg, { huntId: String, puzzleId: Match.Optional(String) });
    return arg;
  },

  async run({ huntId, puzzleId }) {
    check(this.userId, String);

    const hunt = await Hunts.findOneAsync(huntId);
    if (!hunt) {
      throw new Meteor.Error(404, "Unknown hunt");
    }
    const user = await MeteorUsers.findOneAsync(this.userId);
    if (!userMayWritePuzzlesForHunt(user, hunt)) {
      throw new Meteor.Error(401, "Must be an operator to create a board");
    }
    if (hunt.isArchived) {
      throw new Meteor.Error(400, "This hunt is archived");
    }
    if (puzzleId) {
      // The hunt board's hidden puzzle is the board's chat, not a puzzle
      await assertNotWhiteboardPuzzle(puzzleId);
      const puzzle = await Puzzles.findOneAsync({
        _id: puzzleId,
        hunt: huntId,
      });
      if (!puzzle) {
        throw new Meteor.Error(404, "Unknown puzzle");
      }
    }

    this.unblock();
    const had = puzzleId ? await findBoard(boardScope(huntId, puzzleId)) : true;
    const documentId = await ensureBoard(hunt, puzzleId, this.userId);
    // People already on the puzzle find out from its chat
    if (puzzleId && !had) {
      await sendChatMessageInternal({
        puzzleId,
        content: contentFromMessage(
          i18n.t(
            "puzzle.board.added",
            "{{name}} added a board to this puzzle, beside the sheet",
            {
              lng: serverLanguage,
              name: user?.displayName ?? "Someone",
              interpolation: { escapeValue: false },
            },
          ),
        ),
        sender: undefined,
      });
    }
    return documentId;
  },
});
