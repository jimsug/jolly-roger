import { cleanup, render as rtlRender, screen } from "@testing-library/react";
import { assert } from "chai";
import { MemoryRouter } from "react-router";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import { ViewersShownContext } from "../../../../imports/client/components/fork/puzzleList/context";
import Puzzle from "../../../../imports/client/components/Puzzle";
import { lightTheme } from "../../../../imports/client/theme";
import Hunts from "../../../../imports/lib/models/Hunts";
import type { PuzzleType } from "../../../../imports/lib/models/Puzzles";
import type { TagType } from "../../../../imports/lib/models/Tags";
import { LoggedIn, stubMeteorUser } from "./loggedIn";

const render = (ui: Parameters<typeof rtlRender>[0]) =>
  rtlRender(ui, { wrapper: LoggedIn });

const HUNT_ID = "forkPuzzleRowHunt";

// The client's own copy of the hunts, which a row reads the hunt's
// unlockable-puzzles setting from
const localHunts = (
  Hunts.collection as unknown as {
    _collection: {
      insert: (doc: object) => string;
      remove: (selector: object) => number;
    };
  }
)._collection;

const tag = (_id: string, name: string): TagType => ({
  _id,
  hunt: HUNT_ID,
  name,
  deleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: "user",
});

const huntTags = [
  tag("high", "priority:high"),
  tag("cryptic", "cryptic"),
  tag("events", "group:events"),
  tag("metaForEvents", "meta-for:events"),
];

const puzzle = (fields: Partial<PuzzleType> = {}): PuzzleType => ({
  _id: "forkPuzzleRowPuzzle",
  hunt: HUNT_ID,
  title: "Crossword",
  tags: [],
  answers: [],
  expectedAnswerCount: 1,
  deleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: "user",
  ...fields,
});

const renderRow = (
  shown: PuzzleType,
  {
    suppressTags,
    showViewers,
  }: { suppressTags?: string[]; showViewers?: boolean } = {},
) => {
  const { container } = render(
    <ThemeProvider theme={lightTheme}>
      <MemoryRouter>
        <ViewersShownContext value={showViewers ?? false}>
          <Puzzle
            puzzle={shown}
            bookmarked={false}
            allTags={huntTags}
            canUpdate
            canDestroy={false}
            suppressTags={suppressTags}
          />
        </ViewersShownContext>
      </MemoryRouter>
    </ThemeProvider>,
  );
  const row = container.firstElementChild;
  assert.instanceOf(row, HTMLElement);
  return row;
};

const lockedPuzzle = puzzle({
  locked: true,
  lockedSummary: "Behind the fountain",
});

describe("puzzle list row (fork parts)", function () {
  const setUnlockable = (allowUnlockablePuzzles: boolean) => {
    localHunts.remove({ _id: HUNT_ID });
    localHunts.insert({ _id: HUNT_ID, deleted: false, allowUnlockablePuzzles });
  };

  // Deputy mode, so the row has its operator buttons
  beforeEach(function () {
    stubMeteorUser();
    localStorage.setItem(
      "operatorActionsHidden",
      JSON.stringify({ [HUNT_ID]: false }),
    );
  });

  afterEach(function () {
    cleanup();
    sinon.restore();
    localHunts.remove({ _id: HUNT_ID });
    localStorage.removeItem("operatorActionsHidden");
  });

  it("swaps a locked puzzle's bookmark and activity for interest and its summary", function () {
    setUnlockable(true);
    const row = renderRow(lockedPuzzle);
    assert.isTrue(row.dataset.locked !== undefined);
    assert.isNull(screen.queryByTitle("Bookmark puzzle"));
    assert.exists(screen.getByTitle("I'm interested..."));
    assert.exists(screen.getByTitle("Unlock puzzle..."));
    // The summary takes the activity column's place
    const summary = screen.getByTitle("Behind the fountain");
    assert.isTrue((summary.nextElementSibling as HTMLElement).hidden);
  });

  it("keeps an empty activity column after a locked summary while viewers show", function () {
    setUnlockable(true);
    renderRow(lockedPuzzle, { showViewers: true });
    const activity = screen.getByTitle("Behind the fountain")
      .nextElementSibling as HTMLElement;
    assert.isFalse(activity.hidden);
    assert.equal(activity.childElementCount, 0);
  });

  it("shows a locked puzzle as an ordinary row while the hunt doesn't allow them", function () {
    setUnlockable(false);
    const row = renderRow(lockedPuzzle);
    assert.isFalse(row.dataset.locked !== undefined);
    assert.exists(screen.getByTitle("Bookmark puzzle"));
    assert.isNull(screen.queryByTitle("I'm interested..."));
    assert.isNull(screen.queryByText("Behind the fountain"));
  });

  it("leaves status tags and a section's own meta-for tag out of the chips", function () {
    setUnlockable(false);
    const row = renderRow(
      puzzle({ tags: ["high", "cryptic", "events", "metaForEvents"] }),
      { suppressTags: ["events"] },
    );
    const chips = [...row.querySelectorAll<HTMLElement>("[data-tag-name]")].map(
      (chip) => chip.dataset.tagName,
    );
    assert.deepEqual(chips, ["cryptic"]);
  });
});
