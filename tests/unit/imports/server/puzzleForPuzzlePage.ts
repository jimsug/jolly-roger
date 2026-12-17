import { Accounts } from "meteor/accounts-base";
import type { Mongo } from "meteor/mongo";
import { assert } from "chai";
import Bookmarks from "../../../../imports/lib/models/Bookmarks";
import Documents from "../../../../imports/lib/models/Documents";
import Guesses from "../../../../imports/lib/models/Guesses";
import MeteorUsers from "../../../../imports/lib/models/MeteorUsers";
import Puzzles from "../../../../imports/lib/models/Puzzles";
import Tags from "../../../../imports/lib/models/Tags";
import puzzleForPuzzlePage from "../../../../imports/lib/publications/puzzleForPuzzlePage";
import puzzlesForPuzzleList from "../../../../imports/lib/publications/puzzlesForPuzzleList";
import asUser from "../../../lib/asUser";
import createTestHunt from "../../../lib/createTestHunt";
import resetDatabase from "../../../lib/resetDatabase";
import StubSubscription, {
  publishHandler,
} from "../../../lib/StubSubscription";

// The puzzle page subscribes to forPuzzlePage for the puzzle it shows, and
// HuntApp holds forPuzzleList (without deleted puzzles) for the whole hunt.
// Between them the page gets what forPuzzlePage alone used to send, but only
// the puzzle's own share is published again when the user opens another one.
describe("puzzleForPuzzlePage", function () {
  this.timeout(30000);

  let huntId: string;
  let memberId: string;
  let otherMemberId: string;
  let outsiderId: string;
  let puzzleId: string;
  let otherPuzzleId: string;
  let replacedId: string;
  let tagIds: string[];

  before(async function () {
    await resetDatabase("puzzleForPuzzlePage");
    const makeUser = (email: string) =>
      Accounts.createUserAsync({ email, password: "password" });
    memberId = await makeUser("member@example.com");
    otherMemberId = await makeUser("other@example.com");
    outsiderId = await makeUser("outsider@example.com");
    huntId = await createTestHunt(memberId);
    const otherHuntId = await createTestHunt(memberId);
    for (const id of [memberId, otherMemberId]) {
      await MeteorUsers.updateAsync(id, { $set: { hunts: [huntId] } });
    }
    await MeteorUsers.updateAsync(outsiderId, {
      $set: { hunts: [otherHuntId] },
    });

    await asUser(memberId, async () => {
      tagIds = [
        await Tags.insertAsync({ hunt: huntId, name: "group:one" }),
        await Tags.insertAsync({ hunt: huntId, name: "group:two" }),
      ];
      const puzzle = (title: string) =>
        Puzzles.insertAsync({
          hunt: huntId,
          title,
          tags: tagIds,
          answers: [],
          expectedAnswerCount: 1,
        });
      puzzleId = await puzzle("This one");
      otherPuzzleId = await puzzle("Another");
      // Deleted in favour of this one
      replacedId = await puzzle("Replaced");
      await Puzzles.updateAsync(replacedId, { $set: { replacedBy: puzzleId } });
      await Puzzles.destroyAsync(replacedId);

      for (const puzzle of [puzzleId, otherPuzzleId]) {
        await Documents.insertAsync({
          hunt: huntId,
          puzzle,
          provider: "google",
          value: { type: "spreadsheet", id: `sheet-${puzzle}` },
        });
        await Guesses.insertAsync({
          hunt: huntId,
          puzzle,
          guess: "ANSWER",
          state: "pending",
        });
      }
    });
    await asUser(memberId, () =>
      Bookmarks.insertAsync({
        hunt: huntId,
        puzzle: otherPuzzleId,
        user: memberId,
      }),
    );
    await asUser(otherMemberId, () =>
      Bookmarks.insertAsync({
        hunt: huntId,
        puzzle: puzzleId,
        user: otherMemberId,
      }),
    );
  });

  // What the puzzle page's own subscription sends, by collection
  const forPuzzlePage = async (userId: string, puzzle: string) => {
    const sub = new StubSubscription(userId);
    try {
      await publishHandler(puzzleForPuzzlePage.name).call(sub, {
        puzzleId: puzzle,
        huntId,
      });
      const ids = (collection: string) => [...sub.published(collection).keys()];
      return {
        puzzles: ids(Puzzles.name),
        tags: ids(Tags.name),
        bookmarks: ids(Bookmarks.name),
        documents: ids(Documents.name),
        guesses: ids(Guesses.name),
      };
    } finally {
      sub.stop();
    }
  };

  // What HuntApp's hunt-level subscription sends, by collection
  const forHunt = async (userId: string) => {
    const sub = new StubSubscription(userId);
    try {
      const result = (await publishHandler(puzzlesForPuzzleList.name).call(
        sub,
        { huntId, includeDeleted: false },
      )) as Mongo.Cursor<{ _id: string }>[];
      const [puzzles = [], tags = [], bookmarks = []] = await Promise.all(
        result.map(async (cursor) =>
          (await cursor.fetchAsync()).map((d) => d._id),
        ),
      );
      return { puzzles, tags, bookmarks };
    } finally {
      sub.stop();
    }
  };

  const idsOf = async <T extends { _id: string }>(cursor: Mongo.Cursor<T>) =>
    (await cursor.fetchAsync()).map((d) => d._id);

  it("publishes only the puzzle's own data", async function () {
    const published = await forPuzzlePage(memberId, puzzleId);
    assert.sameMembers(published.puzzles, [puzzleId]);
    assert.isEmpty(published.tags);
    assert.isEmpty(published.bookmarks);
    assert.sameMembers(
      published.documents,
      await idsOf(Documents.find({ puzzle: puzzleId })),
    );
    assert.sameMembers(
      published.guesses,
      await idsOf(Guesses.find({ puzzle: puzzleId })),
    );
  });

  it("still publishes a deleted puzzle and its replacement", async function () {
    const published = await forPuzzlePage(memberId, replacedId);
    assert.sameMembers(published.puzzles, [replacedId, puzzleId]);
  });

  it("leaves the hunt's puzzles, tags and bookmarks to the hunt-level subscription", async function () {
    const hunt = await forHunt(memberId);
    assert.sameMembers(hunt.puzzles, [puzzleId, otherPuzzleId]);
    assert.sameMembers(hunt.tags, tagIds);
    assert.sameMembers(
      hunt.bookmarks,
      await idsOf(Bookmarks.find({ user: memberId })),
    );

    // Together they are what the puzzle page publication sent on its own
    // before: the hunt's live puzzles, this puzzle and its replacement, the
    // hunt's tags, the user's bookmarks and this puzzle's documents and
    // guesses
    for (const puzzle of [puzzleId, replacedId]) {
      const page = await forPuzzlePage(memberId, puzzle);
      const replacement = (await Puzzles.findOneAllowingDeletedAsync(puzzle))
        ?.replacedBy;
      assert.sameMembers(
        [...new Set([...hunt.puzzles, ...page.puzzles])],
        [
          ...new Set([
            ...(await idsOf(Puzzles.find({ hunt: huntId }))),
            puzzle,
            ...(replacement ? [replacement] : []),
          ]),
        ],
      );
      assert.sameMembers(
        [...hunt.tags, ...page.tags],
        await idsOf(Tags.find({ hunt: huntId })),
      );
      assert.sameMembers(
        [...hunt.bookmarks, ...page.bookmarks],
        await idsOf(Bookmarks.find({ hunt: huntId, user: memberId })),
      );
    }
  });

  it("publishes nothing to someone outside the hunt", async function () {
    const page = await forPuzzlePage(outsiderId, puzzleId);
    assert.deepEqual(page, {
      puzzles: [],
      tags: [],
      bookmarks: [],
      documents: [],
      guesses: [],
    });
    const hunt = await forHunt(outsiderId);
    assert.deepEqual(hunt, { puzzles: [], tags: [], bookmarks: [] });
  });
});
