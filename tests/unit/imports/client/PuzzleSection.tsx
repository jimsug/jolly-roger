import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import { MemoryRouter } from "react-router";
import { ThemeProvider } from "styled-components";
import PuzzleSection from "../../../../imports/client/components/PuzzleSection";
import type { PuzzleListCollapse } from "../../../../imports/client/hooks/usePuzzleListCollapse";
import { lightTheme } from "../../../../imports/client/theme";
import type { PuzzleListSection } from "../../../../imports/lib/buildPuzzleList";
import type { PuzzleType } from "../../../../imports/lib/models/Puzzles";
import type { TagType } from "../../../../imports/lib/models/Tags";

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

const tagSection = (
  puzzles: PuzzleType[],
  suppressedTagIds = [tag._id],
): PuzzleListSection => ({
  kind: "tag",
  key: tag._id,
  tag,
  puzzles,
  subsections: [],
  suppressedTagIds,
});

// Collapsed, so only the header renders
const renderSection = (
  section: PuzzleListSection,
  {
    addPuzzleCallback,
    toggle = () => undefined,
  }: {
    addPuzzleCallback?: (tagIds: string[]) => void;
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
        <PuzzleSection
          section={section}
          collapse={collapse}
          bookmarked={new Set()}
          allTags={[outerTag, tag]}
          canUpdate={false}
          addPuzzleCallback={addPuzzleCallback}
        />
      </MemoryRouter>
    </ThemeProvider>,
  );
};

describe("PuzzleSection", function () {
  afterEach(function () {
    cleanup();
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
      addPuzzleCallback: (tagIds) => added.push(tagIds),
      toggle: (key) => toggled.push(key),
    });
    fireEvent.click(screen.getByRole("button", { name: /Add puzzle here/ }));
    assert.deepEqual(added, [[outerTag._id, tag._id]]);
    // The button sits in the header, but doesn't also collapse the group
    assert.deepEqual(toggled, []);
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
