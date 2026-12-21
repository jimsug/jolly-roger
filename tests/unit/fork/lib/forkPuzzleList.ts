import { assert } from "chai";
import type {
  PuzzleListInput,
  PuzzleListSection,
} from "../../../../imports/lib/buildPuzzleList";
import {
  buildForkPuzzleList,
  type PuzzleListExtras,
} from "../../../../imports/lib/fork/forkPuzzleList";
import type { PuzzleType } from "../../../../imports/lib/models/Puzzles";
import type { TagType } from "../../../../imports/lib/models/Tags";
import {
  TAG_SYNONYMS,
  type TagSynonymRule,
} from "../../../../imports/lib/tagNames";

const hunt = "hunt_id";
const stubUserId = "user";
const allTags: TagType[] = [];
const allTagsByName: Map<string, TagType> = new Map();

function makeTag(name: string): TagType {
  const tag = {
    _id: `fork_list_tag_${name}`,
    name,
    hunt,
    deleted: false,
    createdBy: stubUserId,
    createdAt: new Date(1000 + allTags.length),
    updatedBy: undefined,
    updatedAt: new Date(1000 + allTags.length),
  };
  allTags.push(tag);
  allTagsByName.set(name, tag);
  return tag;
}

let puzzleCount = 0;

function makePuzzle(
  title: string,
  tagNames: string[],
  opts: {
    answers?: string[];
    expectedAnswerCount?: number;
    locked?: boolean;
    kind?: "whiteboard";
  } = {},
): PuzzleType {
  const { answers = [], expectedAnswerCount = 1, locked, kind } = opts;
  const puzzle = {
    _id: `fork_list_puz_${puzzleCount}`,
    hunt,
    tags: tagNames.map(
      (name) => (allTagsByName.get(name) ?? makeTag(name))._id,
    ),
    title,
    answers,
    expectedAnswerCount,
    url: "http://example.com",
    deleted: false,
    createdBy: stubUserId,
    createdAt: new Date(2000 + puzzleCount),
    updatedBy: undefined,
    updatedAt: new Date(2000 + puzzleCount),
    replacedBy: undefined,
    locked,
    kind,
  };
  puzzleCount += 1;
  return puzzle;
}

function build(
  input: Partial<PuzzleListInput> & Partial<PuzzleListExtras> = {},
) {
  const {
    matchesSearch,
    lockedDisplayMode = "all",
    isOffsite = false,
    synonyms = TAG_SYNONYMS,
    ...rest
  } = input;
  return buildForkPuzzleList(
    {
      puzzles: [],
      deletedPuzzles: undefined,
      tags: allTags,
      bookmarked: new Set(),
      matchesSearch: undefined,
      displayMode: "group",
      showSolved: true,
      ...rest,
    },
    { matchesSearch, lockedDisplayMode, isOffsite, synonyms },
  );
}

function sectionKeys(sections: PuzzleListSection[]) {
  return sections.map((section) => section.key);
}

function puzzleIds(section: PuzzleListSection | undefined) {
  return section?.puzzles.map((puzzle) => puzzle._id);
}

describe("buildForkPuzzleList", function () {
  it("counts a group's progress over all of its puzzles", function () {
    const group = makeTag("group:progress");
    const unsolved = makePuzzle("Progress unsolved", ["group:progress"]);
    const list = build({
      puzzles: [
        unsolved,
        makePuzzle("Progress solved 1", ["group:progress"], {
          answers: ["ONE"],
        }),
        makePuzzle("Progress solved 2", ["group:progress"], {
          answers: ["TWO"],
        }),
        makePuzzle("Progress notes", ["group:progress"], {
          expectedAnswerCount: 0,
        }),
      ],
      showSolved: false,
      matchesSearch: (puzzle) => puzzle._id === unsolved._id,
    });
    const section = list.sections.find((s) => s.key === group._id);
    assert.deepEqual(puzzleIds(section), [unsolved._id]);
    assert.deepEqual(section?.progress, { unsolved: 1, solved: 2 });
  });

  it("hides solved puzzles and falls back to them as upstream does", function () {
    const unsolved = makePuzzle("Unsolved", []);
    const solved = makePuzzle("Solved xylophone", [], { answers: ["ANSWER"] });
    const shown = build({ puzzles: [unsolved, solved], showSolved: false });
    assert.deepEqual(puzzleIds(shown.sections[0]), [unsolved._id]);
    assert.isFalse(shown.fellBackToSolved);
    const fellBack = build({
      puzzles: [unsolved, solved],
      showSolved: false,
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
    });
    assert.deepEqual(puzzleIds(fellBack.sections[0]), [solved._id]);
    assert.isTrue(fellBack.fellBackToSolved);
    assert.isFalse(fellBack.fellBackFiltered);
    assert.equal(fellBack.shownCount, 1);
    assert.equal(fellBack.totalCount, 2);
  });

  it("shows only locked or only unlocked puzzles when asked", function () {
    const locked = makePuzzle("Locked", [], { locked: true });
    const unlocked = makePuzzle("Unlocked", []);
    const input = {
      puzzles: [locked, unlocked],
      displayMode: "unlock" as const,
    };
    assert.deepEqual(puzzleIds(build(input).sections[0]), [
      locked._id,
      unlocked._id,
    ]);
    assert.deepEqual(
      puzzleIds(build({ ...input, lockedDisplayMode: "locked" }).sections[0]),
      [locked._id],
    );
    assert.deepEqual(
      puzzleIds(build({ ...input, lockedDisplayMode: "unlocked" }).sections[0]),
      [unlocked._id],
    );
  });

  it("falls back to every match when the locked filter hides them all", function () {
    const locked = makePuzzle("Locked xylophone", [], { locked: true });
    const solvedUnlocked = makePuzzle("Solved xylophone", [], {
      answers: ["ANSWER"],
    });
    const list = build({
      puzzles: [locked, solvedUnlocked, makePuzzle("Other", [])],
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
      displayMode: "unlock",
      showSolved: false,
      lockedDisplayMode: "unlocked",
    });
    assert.isTrue(list.fellBackFiltered);
    assert.isFalse(list.fellBackToSolved);
    assert.deepEqual(puzzleIds(list.sections[0]), [
      locked._id,
      solvedUnlocked._id,
    ]);
    assert.equal(list.shownCount, 2);
  });

  it("applies the locked filter to deleted puzzles on their own", function () {
    const unlocked = makePuzzle("Unlocked", []);
    const deletedLocked = makePuzzle("Deleted locked", [], { locked: true });
    const deletedUnlocked = makePuzzle("Deleted unlocked", []);
    const list = build({
      puzzles: [unlocked],
      deletedPuzzles: [deletedLocked, deletedUnlocked],
      lockedDisplayMode: "locked",
    });
    // The live list falls back, but that doesn't bring back deleted ones
    assert.isTrue(list.fellBackFiltered);
    assert.deepEqual(sectionKeys(list.sections), ["ungrouped", "deleted"]);
    assert.deepEqual(puzzleIds(list.sections[0]), [unlocked._id]);
    assert.deepEqual(puzzleIds(list.sections[1]), [deletedLocked._id]);
  });

  it("sinks puzzles needing someone on site for remote hunters", function () {
    const group = makeTag("group:onsite");
    const campus = makePuzzle("Campus", ["group:onsite", "where:campus"]);
    const regular = makePuzzle("Regular", ["group:onsite"]);
    const input = {
      puzzles: [campus, regular],
      bookmarked: new Set([campus._id, regular._id]),
    };

    const onsite = build(input);
    assert.deepEqual(sectionKeys(onsite.sections), ["bookmarked", group._id]);
    assert.deepEqual(puzzleIds(onsite.sections[0]), [campus._id, regular._id]);
    assert.deepEqual(puzzleIds(onsite.sections[1]), [campus._id, regular._id]);

    const offsite = build({ ...input, isOffsite: true });
    assert.deepEqual(puzzleIds(offsite.sections[0]), [regular._id, campus._id]);
    assert.deepEqual(puzzleIds(offsite.sections[1]), [regular._id, campus._id]);
  });

  it("reads tags through the synonym table it's given", function () {
    const group = makeTag("group:synonyms");
    const site = makePuzzle("Site", ["group:synonyms", "site:campus"]);
    const regular = makePuzzle("Regular", ["group:synonyms"]);
    const admin = makePuzzle("Admin", ["admin"]);
    const synonyms: TagSynonymRule[] = [
      ...TAG_SYNONYMS,
      { kind: "prefix", match: "site:", to: "where:" },
      { kind: "tag", match: "admin", to: "administrivia" },
    ];
    const input = { puzzles: [site, regular, admin], isOffsite: true };

    const builtIn = build(input);
    assert.deepEqual(sectionKeys(builtIn.sections), [group._id, "ungrouped"]);
    assert.deepEqual(puzzleIds(builtIn.sections[0]), [site._id, regular._id]);

    const custom = build({ ...input, synonyms });
    // The renamed administrivia tag gets a group, at the top
    assert.deepEqual(sectionKeys(custom.sections), [
      allTagsByName.get("admin")?._id,
      group._id,
    ]);
    assert.deepEqual(puzzleIds(custom.sections[1]), [regular._id, site._id]);
  });

  it("names the one live puzzle shown, if there's only one", function () {
    const only = makePuzzle("Only xylophone", []);
    const other = makePuzzle("Other xylophone", []);
    const deleted = makePuzzle("Deleted xylophone", []);
    const matchesSearch = (puzzle: PuzzleType) =>
      puzzle.title.includes("xylophone");
    assert.equal(
      build({ puzzles: [only], deletedPuzzles: [deleted], matchesSearch })
        .singleMatch,
      only,
    );
    assert.isUndefined(
      build({ puzzles: [only, other], matchesSearch }).singleMatch,
    );
    assert.isUndefined(
      build({ puzzles: [], deletedPuzzles: [deleted], matchesSearch })
        .singleMatch,
    );
  });

  it("never lists the board's anchor puzzle", function () {
    const anchor = makePuzzle("Board", [], { kind: "whiteboard" });
    const regular = makePuzzle("Regular", []);
    const list = build({ puzzles: [anchor, regular] });
    assert.deepEqual(puzzleIds(list.sections[0]), [regular._id]);
    assert.equal(list.totalCount, 1);
  });
});
