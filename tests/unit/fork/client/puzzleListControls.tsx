import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import { MemoryRouter, Route, Routes } from "react-router";
import { ThemeProvider } from "styled-components";
import {
  createResultStore,
  ForkPuzzleListContext,
  type ForkPuzzleListState,
} from "../../../../imports/client/components/fork/puzzleList/context";
import PuzzleListControls from "../../../../imports/client/components/PuzzleListControls";
import { lightTheme } from "../../../../imports/client/theme";
import type { PuzzleType } from "../../../../imports/lib/models/Puzzles";

const HUNT_ID = "controlsHunt";

const crossword: PuzzleType = {
  _id: "crossword",
  hunt: HUNT_ID,
  title: "Crossword",
  tags: [],
  answers: [],
  expectedAnswerCount: 1,
  deleted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: "user",
};

const listState = (
  fields: Partial<ForkPuzzleListState> = {},
): ForkPuzzleListState => ({
  huntId: HUNT_ID,
  allowUnlockablePuzzles: false,
  lockedDisplayMode: "all",
  setLockedDisplayMode: () => undefined,
  viewersShown: false,
  setViewersShown: () => undefined,
  isOffsite: false,
  tagSynonyms: [],
  addModal: { current: null },
  addPuzzleCallback: undefined,
  singleMatch: createResultStore<PuzzleType | undefined>(undefined),
  ...fields,
});

const renderControls = (state: ForkPuzzleListState) =>
  render(
    <ThemeProvider theme={lightTheme}>
      <MemoryRouter initialEntries={[`/hunts/${HUNT_ID}/puzzles`]}>
        <ForkPuzzleListContext value={state}>
          <Routes>
            <Route
              path="/hunts/:huntId/puzzles"
              element={
                <PuzzleListControls
                  huntId={HUNT_ID}
                  tags={[]}
                  canUpdate={false}
                  canDestroy={false}
                  displayMode="group"
                  onDisplayModeChange={() => undefined}
                  showSolved
                  onShowSolvedChange={() => undefined}
                  operatorActionsHidden
                  onOperatorActionsHiddenChange={() => undefined}
                  searchString="cross"
                  onSearchStringChange={() => undefined}
                />
              }
            />
            <Route
              path="/hunts/:huntId/puzzles/:puzzleId"
              element={<div>Opened</div>}
            />
          </Routes>
        </ForkPuzzleListContext>
      </MemoryRouter>
    </ThemeProvider>,
  );

describe("puzzle list controls (fork parts)", function () {
  afterEach(function () {
    cleanup();
  });

  it("adds the viewers toggle, and the locked filter where the hunt has locked puzzles", function () {
    renderControls(listState());
    assert.exists(screen.getByText("Viewers"));
    assert.isNull(screen.queryByText("Locked puzzles"));
    cleanup();
    renderControls(listState({ allowUnlockablePuzzles: true }));
    assert.exists(screen.getByText("Locked puzzles"));
  });

  it("mentions viewers in the filter box while they're shown", function () {
    renderControls(listState({ viewersShown: true }));
    assert.exists(
      screen.getByPlaceholderText("Filter by title, answer, tag, or viewer"),
    );
  });

  it("opens a lone match on Enter", function () {
    const singleMatch = createResultStore<PuzzleType | undefined>(crossword);
    renderControls(listState({ singleMatch }));
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    assert.exists(screen.getByText("Opened"));
  });
});
