import Documents from "../../lib/models/Documents";
import Guesses from "../../lib/models/Guesses";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Puzzles from "../../lib/models/Puzzles";
import puzzleForPuzzlePage from "../../lib/publications/puzzleForPuzzlePage";
import PublicationMerger from "../PublicationMerger";
import publishJoinedQuery from "../publishJoinedQuery";
import definePublication from "./definePublication";
import publishCursor from "./publishCursor";

// Just what's specific to one puzzle. The hunt's puzzles and tags, and the
// user's bookmarks, which the page also needs, come from the client's
// hunt-level subscription to Puzzles.publications.forPuzzleList (see HuntApp),
// so moving between puzzles doesn't publish the whole hunt again each time.
definePublication(puzzleForPuzzlePage, {
  async run({ puzzleId, huntId }) {
    if (!this.userId) {
      return [];
    }

    const user = await MeteorUsers.findOneAsync(this.userId);
    if (!user?.hunts?.includes(huntId)) {
      return [];
    }

    const merger = new PublicationMerger(this);

    await publishCursor(
      merger.newSub(),
      Documents.name,
      Documents.find({ hunt: huntId, puzzle: puzzleId }),
    );
    await publishCursor(
      merger.newSub(),
      Guesses.name,
      Guesses.find({ hunt: huntId, puzzle: puzzleId }),
    );

    // This puzzle, even if it's deleted, and its replacement
    await publishJoinedQuery(
      merger.newSub(),
      {
        model: Puzzles,
        allowDeleted: true,
        foreignKeys: [
          {
            field: "replacedBy",
            join: {
              model: Puzzles,
              allowDeleted: true,
            },
          },
        ],
      },
      { _id: puzzleId, hunt: huntId },
    );

    this.ready();
    return undefined;
  },
});
