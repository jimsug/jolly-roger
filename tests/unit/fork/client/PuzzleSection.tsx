import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
} from "@testing-library/react";
import { assert } from "chai";
import { MemoryRouter } from "react-router";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import {
  createResultStore,
  ForkPuzzleListContext,
  type ForkPuzzleListState,
} from "../../../../imports/client/components/fork/puzzleList/context";
import PuzzleSection from "../../../../imports/client/components/PuzzleSection";
import type { PuzzleListCollapse } from "../../../../imports/client/hooks/usePuzzleListCollapse";
import { lightTheme } from "../../../../imports/client/theme";
import type { ForkPuzzleListSection } from "../../../../imports/lib/fork/forkPuzzleList";
import type { PuzzleType } from "../../../../imports/lib/models/Puzzles";
import type { TagType } from "../../../../imports/lib/models/Tags";
import { computeSolvedness } from "../../../../imports/lib/solvedness";
import { LoggedIn, stubMeteorUser } from "./loggedIn";

const render = (ui: Parameters<typeof rtlRender>[0]) =>
  rtlRender(ui, { wrapper: LoggedIn });

const HUNT_ID = "puzzleSectionHunt";

const makeTag = (id: string, name: string): TagType => ({
  _id: id,
  hunt: HUNT_ID,
  name,
  deleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: "user",
});

const outerTag = makeTag("outerTag", "group:outer");
const tag = makeTag("groupTag", "group:events");
const twinTag = makeTag("twinTag", "group:events-twin");

const puzzle = (id: string, answers: string[]): PuzzleType => ({
  _id: id,
  hunt: HUNT_ID,
  title: id,
  tags: [tag._id],
  answers,
  expectedAnswerCount: 1,
  deleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: "user",
});

const progressOf = (puzzles: PuzzleType[]) => ({
  unsolved: puzzles.filter((p) => computeSolvedness(p) === "unsolved").length,
  solved: puzzles.filter((p) => computeSolvedness(p) === "solved").length,
});

const tagSection = (
  puzzles: PuzzleType[],
  suppressedTagIds = [tag._id],
  progress = progressOf(puzzles),
): ForkPuzzleListSection => ({
  kind: "tag",
  key: tag._id,
  tags: [tag],
  progress,
  puzzles,
  subsections: [],
  suppressedTagIds,
});

// Collapsed, so only the header renders
// The list page's state, as far as a section's header reads it
const listState = (): ForkPuzzleListState => ({
  huntId: HUNT_ID,
  allowUnlockablePuzzles: false,
  lockedDisplayMode: "all",
  setLockedDisplayMode: () => undefined,
  viewersShown: false,
  setViewersShown: () => undefined,
  isOffsite: false,
  tagSynonyms: [],
  singleMatch: createResultStore<PuzzleType | undefined>(undefined),
});

const renderSection = (
  section: ForkPuzzleListSection,
  {
    onAddPuzzle,
    toggle = () => undefined,
  }: {
    onAddPuzzle?: (tags: string[]) => void;
    toggle?: (key: string) => void;
  } = {},
) => {
  const collapse: PuzzleListCollapse = {
    isCollapsed: () => true,
    toggle,
    expandAll: () => undefined,
  };
  return render(
    <ThemeProvider theme={lightTheme}>
      <MemoryRouter>
        <ForkPuzzleListContext value={listState()}>
          <PuzzleSection
            section={section}
            collapse={collapse}
            bookmarked={new Set()}
            allTags={[outerTag, tag, twinTag]}
            canUpdate={false}
            canDestroy={false}
            requiredPermissionLevelToDestroy="operator"
            onAddPuzzle={onAddPuzzle}
          />
        </ForkPuzzleListContext>
      </MemoryRouter>
    </ThemeProvider>,
  );
};

describe("PuzzleSection", function () {
  beforeEach(function () {
    stubMeteorUser();
  });

  afterEach(function () {
    cleanup();
    sinon.restore();
  });

  it("counts unsolved puzzles in a mostly solved group", function () {
    renderSection(
      tagSection([
        puzzle("one", ["A"]),
        puzzle("two", ["B"]),
        puzzle("three", ["C"]),
        puzzle("four", []),
      ]),
    );
    assert.exists(screen.getByText("1 of 4 puzzles unsolved"));
  });

  it("counts a fully solved group too", function () {
    renderSection(tagSection([puzzle("one", ["A"]), puzzle("two", ["B"])]));
    assert.exists(screen.getByText("0 of 2 puzzles unsolved"));
  });

  it("counts the whole group, not just the puzzles showing", function () {
    // With solved puzzles hidden, only the unsolved one is listed
    renderSection(
      tagSection([puzzle("four", [])], [tag._id], { unsolved: 1, solved: 3 }),
    );
    assert.exists(screen.getByText("1 of 4 puzzles unsolved"));
  });

  it("leaves the count off a group with nothing to solve", function () {
    renderSection(
      tagSection([{ ...puzzle("notes", []), expectedAnswerCount: 0 }]),
    );
    assert.isNull(screen.queryByText(/puzzles unsolved/));
  });

  it("adds a puzzle with the group's tags and those around it", function () {
    const added: string[][] = [];
    const toggled: string[] = [];
    renderSection(tagSection([puzzle("one", [])], [outerTag._id, tag._id]), {
      onAddPuzzle: (tags) => added.push(tags),
      toggle: (key) => toggled.push(key),
    });
    fireEvent.click(screen.getByRole("button", { name: /Add puzzle here/ }));
    assert.deepEqual(added, [[outerTag.name, tag.name]]);
    // The button sits in the header, but doesn't also collapse the group
    assert.deepEqual(toggled, []);
  });

  it("shows every tag of a merged group, with one count and one add button", function () {
    const added: string[][] = [];
    const puzzles = [puzzle("one", []), puzzle("two", ["B"])];
    renderSection(
      {
        kind: "tag",
        key: tag._id,
        tags: [tag, twinTag],
        progress: progressOf(puzzles),
        puzzles,
        subsections: [],
        suppressedTagIds: [tag._id, twinTag._id],
      },
      { onAddPuzzle: (tags) => added.push(tags) },
    );
    assert.deepEqual(
      [...document.querySelectorAll<HTMLElement>("[data-tag-name]")].map(
        (el) => el.dataset.tagName,
      ),
      ["group:events", "group:events-twin"],
    );
    assert.lengthOf(screen.getAllByText("1 of 2 puzzles unsolved"), 1);
    fireEvent.click(screen.getByRole("button", { name: /Add puzzle here/ }));
    assert.deepEqual(added, [[tag.name, twinTag.name]]);
  });

  it("offers no add button without somewhere to send it", function () {
    renderSection(tagSection([puzzle("one", [])]));
    assert.isNull(screen.queryByRole("button", { name: /Add puzzle here/ }));
  });

  it("labels deleted puzzles as admin only, with no count", function () {
    renderSection({
      kind: "deleted",
      key: "deleted",
      puzzles: [puzzle("gone", [])],
      subsections: [],
      suppressedTagIds: [],
    });
    assert.exists(screen.getByText("Deleted puzzles (admin only)"));
    assert.isNull(screen.queryByText(/puzzles unsolved/));
  });
});
