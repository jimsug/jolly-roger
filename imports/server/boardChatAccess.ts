import { Meteor } from "meteor/meteor";
import Hunts from "../lib/models/Hunts";
import MeteorUsers from "../lib/models/MeteorUsers";
import Puzzles from "../lib/models/Puzzles";
import { isServiceBoardChat } from "./board";
import { assertMayCommentOnBoard } from "./whiteboardShared";

// Who may add to or change a board's comments in a puzzle's chat: anyone in
// the hunt until it's archived. A service board's chat is judged here; the
// service applies the board's own policy before it asks. The in-repo
// whiteboard's chat goes to its board as before.
export default async function assertMayCommentInChat(
  userId: string,
  puzzleId: string,
) {
  const puzzle = await Puzzles.findOneAsync(puzzleId, {
    projection: { hunt: 1 },
  });
  if (!puzzle) {
    throw new Meteor.Error(404, "Unknown puzzle");
  }
  if (!(await isServiceBoardChat(puzzle.hunt, puzzleId))) {
    const { hunt, user } = await assertMayCommentOnBoard(userId, {
      puzzle: puzzleId,
    });
    return { hunt, user };
  }
  const user = await MeteorUsers.findOneAsync(userId, {
    projection: { roles: 1, hunts: 1 },
  });
  if (!user?.hunts?.includes(puzzle.hunt)) {
    throw new Meteor.Error(
      403,
      `User ${userId} is not a member of hunt ${puzzle.hunt}`,
    );
  }
  const hunt = await Hunts.findOneAsync(puzzle.hunt);
  if (!hunt) {
    throw new Meteor.Error(404, "Unknown hunt");
  }
  if (hunt.isArchived) {
    throw new Meteor.Error(403, "This hunt is archived");
  }
  return { hunt, user };
}
