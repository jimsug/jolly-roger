import { assert } from "chai";
import {
  buildPuzzleList,
  type PuzzleListInput,
  type PuzzleListSection,
} from "../../../../imports/lib/buildPuzzleList";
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
    _id: `tag_${name}`,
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
  } = {},
): PuzzleType {
  const { answers = [], expectedAnswerCount = 1, locked } = opts;
  const puzzle = {
    _id: `puz_${puzzleCount}`,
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
  };
  puzzleCount += 1;
  return puzzle;
}

function build(input: Partial<PuzzleListInput>) {
  return buildPuzzleList({
    puzzles: [],
    deletedPuzzles: undefined,
    tags: allTags,
    bookmarked: new Set(),
    matchesSearch: undefined,
    displayMode: "group",
    showSolved: true,
    lockedDisplayMode: "all",
    isOffsite: false,
    synonyms: TAG_SYNONYMS,
    ...input,
  });
}

function sectionKeys(sections: PuzzleListSection[]) {
  return sections.map((section) => section.key);
}

function puzzleIds(section: PuzzleListSection | undefined) {
  return section?.puzzles.map((puzzle) => puzzle._id);
}

describe("buildPuzzleList", function () {
  it("hides solved puzzles but keeps ones with no expected answer", function () {
    const unsolved = makePuzzle("Unsolved", []);
    const solved = makePuzzle("Solved", [], { answers: ["ANSWER"] });
    const noAnswer = makePuzzle("No answer", [], { expectedAnswerCount: 0 });
    const list = build({
      puzzles: [unsolved, solved, noAnswer],
      showSolved: false,
    });
    assert.deepEqual(sectionKeys(list.sections), ["ungrouped"]);
    assert.deepEqual(puzzleIds(list.sections[0]), [unsolved._id, noAnswer._id]);
    assert.equal(list.shownCount, 2);
    assert.equal(list.totalCount, 3);
  });

  it("falls back to solved puzzles when only solved puzzles match", function () {
    const unsolved = makePuzzle("Unsolved", []);
    const solved = makePuzzle("Solved xylophone", [], { answers: ["ANSWER"] });
    const list = build({
      puzzles: [unsolved, solved],
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
      showSolved: false,
    });
    assert.isTrue(list.fellBackToSolved);
    assert.deepEqual(puzzleIds(list.sections[0]), [solved._id]);
    assert.equal(list.shownCount, 1);
  });

  it("does not fall back when nothing matches", function () {
    const unsolved = makePuzzle("Unsolved", []);
    const solved = makePuzzle("Solved", [], { answers: ["ANSWER"] });
    const list = build({
      puzzles: [unsolved, solved],
      matchesSearch: () => false,
      showSolved: false,
    });
    assert.isFalse(list.fellBackToSolved);
    assert.equal(list.shownCount, 0);
    assert.deepEqual(list.sections, []);
  });

  it("falls back even when an unsolved deleted puzzle matches", function () {
    const solved = makePuzzle("Solved xylophone", [], { answers: ["ANSWER"] });
    const deletedUnsolved = makePuzzle("Deleted xylophone", []);
    const list = build({
      puzzles: [solved],
      deletedPuzzles: [deletedUnsolved],
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
      showSolved: false,
    });
    assert.isTrue(list.fellBackToSolved);
    assert.deepEqual(sectionKeys(list.sections), ["ungrouped", "deleted"]);
    assert.deepEqual(puzzleIds(list.sections[0]), [solved._id]);
    assert.deepEqual(puzzleIds(list.sections[1]), [deletedUnsolved._id]);
    assert.equal(list.shownCount, 1);
  });

  it("falls back in the deleted section on its own", function () {
    const unsolved = makePuzzle("Unsolved", []);
    const deletedSolved = makePuzzle("Deleted solved xylophone", [], {
      answers: ["ANSWER"],
    });
    const list = build({
      puzzles: [unsolved],
      deletedPuzzles: [deletedSolved],
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
      showSolved: false,
    });
    assert.isFalse(list.fellBackToSolved);
    assert.deepEqual(sectionKeys(list.sections), ["deleted"]);
    assert.deepEqual(puzzleIds(list.sections[0]), [deletedSolved._id]);
    assert.equal(list.shownCount, 0);
  });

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
    assert.deepEqual(section?.kind === "tag" ? section.progress : undefined, {
      unsolved: 1,
      solved: 2,
    });
  });

  it("orders groups using all puzzles, not just the shown ones", function () {
    const groupA = makeTag("group:a");
    const groupB = makeTag("group:b");
    const list = build({
      puzzles: [
        makePuzzle("A", ["group:a"]),
        makePuzzle("A meta", ["group:a", "meta-for:a"], {
          answers: ["ANSWER"],
        }),
        makePuzzle("B", ["group:b"]),
      ],
      showSolved: false,
    });
    assert.deepEqual(sectionKeys(list.sections), [groupB._id, groupA._id]);
  });

  it("hides enclosing group tags on nested rows", function () {
    const outer = makeTag("group:outer");
    const inner = makeTag("group:inner");
    const list = build({
      puzzles: [
        makePuzzle("Outer", ["group:outer"]),
        makePuzzle("Inner", ["group:outer", "group:inner"]),
      ],
    });
    const outerSection = list.sections[0];
    assert.equal(outerSection?.key, outer._id);
    assert.deepEqual(outerSection?.suppressedTagIds, [outer._id]);
    const innerSection = outerSection?.subsections[0];
    assert.equal(innerSection?.key, inner._id);
    assert.deepEqual(innerSection?.suppressedTagIds, [outer._id, inner._id]);
  });

  it("keys a merged section by its oldest tag and hides all its tags", function () {
    const x = makeTag("group:mx");
    const y = makeTag("group:my");
    const list = build({
      puzzles: [
        makePuzzle("First", ["group:mx", "group:my"]),
        makePuzzle("Second", ["group:mx", "group:my"]),
      ],
    });
    assert.equal(list.sections.length, 1);
    const section = list.sections[0]!;
    assert.equal(section.kind, "tag");
    assert.equal(section.key, x._id);
    assert.deepEqual(section.kind === "tag" ? section.tags : [], [x, y]);
    assert.deepEqual(section.suppressedTagIds, [x._id, y._id]);
  });

  it("does not merge groups that only match on shown puzzles", function () {
    const sx = makeTag("group:sx");
    const sy = makeTag("group:sy");
    const shared = makePuzzle("Shared", ["group:sx", "group:sy"]);
    const list = build({
      puzzles: [
        shared,
        makePuzzle("Solved X", ["group:sx"], { answers: ["ANSWER"] }),
        makePuzzle("Solved Y", ["group:sy"], { answers: ["ANSWER"] }),
      ],
      showSolved: false,
    });
    assert.deepEqual(sectionKeys(list.sections), [sx._id, sy._id]);
    assert.deepEqual(puzzleIds(list.sections[0]), [shared._id]);
    assert.deepEqual(puzzleIds(list.sections[1]), [shared._id]);
  });

  it("drops groups with no shown puzzles, including nested ones", function () {
    const kept = makeTag("group:kept");
    makeTag("group:kept-inner");
    makeTag("group:dropped");
    const list = build({
      puzzles: [
        makePuzzle("Kept xylophone", ["group:kept"]),
        makePuzzle("Kept inner", ["group:kept", "group:kept-inner"]),
        makePuzzle("Dropped", ["group:dropped"]),
      ],
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
    });
    assert.deepEqual(sectionKeys(list.sections), [kept._id]);
    assert.deepEqual(list.sections[0]?.subsections, []);
  });

  it("keeps a group when only its subgroup has shown puzzles", function () {
    const parent = makeTag("group:parent");
    const child = makeTag("group:child");
    const childPuzzle = makePuzzle("Child xylophone", [
      "group:parent",
      "group:child",
    ]);
    const list = build({
      puzzles: [makePuzzle("Parent", ["group:parent"]), childPuzzle],
      matchesSearch: (puzzle) => puzzle.title.includes("xylophone"),
    });
    assert.deepEqual(sectionKeys(list.sections), [parent._id]);
    const parentSection = list.sections[0];
    assert.deepEqual(puzzleIds(parentSection), []);
    assert.deepEqual(sectionKeys(parentSection?.subsections ?? []), [
      child._id,
    ]);
    assert.deepEqual(puzzleIds(parentSection?.subsections[0]), [
      childPuzzle._id,
    ]);
  });

  it("sorts a group's puzzles with its own meta first", function () {
    const plain = makePuzzle("Plain", ["group:x"]);
    const meta = makePuzzle("Meta", ["group:x", "is:meta"]);
    const metaFor = makePuzzle("Meta for x", ["group:x", "meta-for:x"]);
    const list = build({ puzzles: [plain, meta, metaFor] });
    assert.deepEqual(puzzleIds(list.sections[0]), [
      metaFor._id,
      meta._id,
      plain._id,
    ]);
  });

  it("puts ungrouped puzzles and unloaded tags in the ungrouped section", function () {
    const ungrouped = makePuzzle("Ungrouped", []);
    const withUnloadedTag = {
      ...makePuzzle("Unloaded tag", []),
      tags: ["tag_not_loaded"],
    };
    const list = build({ puzzles: [ungrouped, withUnloadedTag] });
    assert.deepEqual(sectionKeys(list.sections), ["ungrouped"]);
    assert.deepEqual(puzzleIds(list.sections[0]), [
      ungrouped._id,
      withUnloadedTag._id,
    ]);
    assert.deepEqual(list.sections[0]?.suppressedTagIds, []);
  });

  it("lists shown puzzles by creation time in unlock mode", function () {
    const first = makePuzzle("First", []);
    const second = makePuzzle("Second", []);
    const third = makePuzzle("Third", []);
    const solved = makePuzzle("Solved", [], { answers: ["ANSWER"] });
    const meta = makePuzzle("Meta", ["is:meta"]);
    const list = build({
      puzzles: [third, meta, first, solved, second],
      displayMode: "unlock",
      showSolved: false,
    });
    assert.deepEqual(sectionKeys(list.sections), ["all"]);
    assert.equal(list.sections[0]?.kind, "all");
    assert.deepEqual(puzzleIds(list.sections[0]), [
      first._id,
      second._id,
      third._id,
      meta._id,
    ]);
  });

  it("shows bookmarks first and deleted puzzles last", function () {
    const bookmarkedUnsolved = makePuzzle("Bookmarked match", []);
    const bookmarkedSolved = makePuzzle("Bookmarked solved match", [], {
      answers: ["ANSWER"],
    });
    const deletedUnsolved = makePuzzle("Deleted match", []);
    const deletedSolved = makePuzzle("Deleted solved match", [], {
      answers: ["ANSWER"],
    });
    const deletedNonMatching = makePuzzle("Deleted other", []);
    const input = {
      puzzles: [bookmarkedUnsolved, bookmarkedSolved],
      bookmarked: new Set([bookmarkedUnsolved._id, bookmarkedSolved._id]),
      matchesSearch: (puzzle: PuzzleType) => puzzle.title.includes("match"),
      showSolved: false,
    };

    const list = build({
      ...input,
      deletedPuzzles: [deletedUnsolved, deletedSolved, deletedNonMatching],
    });
    assert.deepEqual(sectionKeys(list.sections), [
      "bookmarked",
      "ungrouped",
      "deleted",
    ]);
    assert.deepEqual(puzzleIds(list.sections[0]), [bookmarkedUnsolved._id]);
    assert.deepEqual(puzzleIds(list.sections[2]), [deletedUnsolved._id]);

    const withoutDeleted = build({ ...input, deletedPuzzles: undefined });
    assert.deepEqual(sectionKeys(withoutDeleted.sections), [
      "bookmarked",
      "ungrouped",
    ]);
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
    assert.isTrue(list.fellBackToSolved);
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
    assert.isTrue(list.fellBackToSolved);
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
});
