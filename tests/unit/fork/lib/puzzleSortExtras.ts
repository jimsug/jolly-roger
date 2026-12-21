import { assert } from "chai";
import type { PuzzleType } from "../../../../imports/lib/models/Puzzles";
import type { TagType } from "../../../../imports/lib/models/Tags";
import {
  puzzleInterestingness,
  sortPuzzlesByRelevanceWithinPuzzleGroup,
} from "../../../../imports/lib/puzzle-sort-and-group";

const hunt = "hunt_id";
const allTagsById: Map<string, TagType> = new Map();
const allTagsByName: Map<string, TagType> = new Map();

function makeTag(name: string): TagType {
  const _id = `fork_sort_tag_${name}`;
  const tag = {
    _id,
    name,
    hunt,
    deleted: false,
    createdBy: "user",
    createdAt: new Date(1000 + allTagsById.size),
    updatedBy: undefined,
    updatedAt: new Date(1000 + allTagsById.size),
  };
  allTagsById.set(_id, tag);
  allTagsByName.set(name, tag);
  return tag;
}

let puzCounter = 0;

function makePuzzle(title: string, tags: string[]): PuzzleType {
  const puzzle = {
    _id: `fork_sort_puz_${puzCounter}`,
    hunt,
    tags: tags.map((name) => (allTagsByName.get(name) ?? makeTag(name))._id),
    title,
    answers: [],
    expectedAnswerCount: 1,
    url: "http://example.com",
    deleted: false,
    createdBy: "user",
    createdAt: new Date(2000 + puzCounter),
    updatedBy: undefined,
    updatedAt: new Date(2000 + puzCounter),
    replacedBy: undefined,
  };
  puzCounter += 1;
  return puzzle;
}

const offsite = { isOffsite: true };

describe("puzzle sorting extras", function () {
  describe("demotions", function () {
    it("sinks priority:low puzzles for everyone", function () {
      const lowPuz = makePuzzle("Low", ["priority:low"]);
      assert.equal(puzzleInterestingness(lowPuz, allTagsById, []), 1);
      assert.equal(puzzleInterestingness(lowPuz, allTagsById, [], offsite), 1);
    });

    it("sinks on-site-only puzzles below priority:low for offsite solvers only", function () {
      const campusPuz = makePuzzle("Campus", ["where:campus"]);
      const mitPuz = makePuzzle("MIT", ["where:mit", "priority:low"]);
      const elsewherePuz = makePuzzle("Elsewhere", ["where:sydney"]);
      assert.equal(puzzleInterestingness(campusPuz, allTagsById, []), 0);
      assert.equal(
        puzzleInterestingness(campusPuz, allTagsById, [], offsite),
        2,
      );
      assert.equal(puzzleInterestingness(mitPuz, allTagsById, []), 1);
      assert.equal(puzzleInterestingness(mitPuz, allTagsById, [], offsite), 2);
      assert.equal(
        puzzleInterestingness(elsewherePuz, allTagsById, [], offsite),
        0,
      );
    });

    it("never demotes metas or administrivia", function () {
      const lowMeta = makePuzzle("Low meta", ["is:meta", "priority:low"]);
      const campusAdmin = makePuzzle("Campus admin", [
        "administrivia",
        "where:campus",
      ]);
      assert.equal(
        puzzleInterestingness(lowMeta, allTagsById, [], offsite),
        -1,
      );
      assert.equal(
        puzzleInterestingness(campusAdmin, allTagsById, [], offsite),
        -5,
      );
    });
  });

  it("orders by interestingness, then by creation time", function () {
    const low = makePuzzle("Low", ["group:sorted", "priority:low"]);
    const campus = makePuzzle("Campus", ["group:sorted", "where:campus"]);
    const regular = makePuzzle("Regular", ["group:sorted"]);
    const meta = makePuzzle("Meta", ["group:sorted", "meta-for:sorted"]);
    const sharedTags = [allTagsByName.get("group:sorted")!];

    assert.deepEqual(
      sortPuzzlesByRelevanceWithinPuzzleGroup(
        [low, campus, regular, meta],
        sharedTags,
        allTagsById,
      ),
      [meta, campus, regular, low],
    );
    assert.deepEqual(
      sortPuzzlesByRelevanceWithinPuzzleGroup(
        [low, campus, regular, meta],
        sharedTags,
        allTagsById,
        offsite,
      ),
      [meta, regular, low, campus],
    );
  });
});
