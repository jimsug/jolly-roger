import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { assert } from "chai";
import { Suspense } from "react";
import { ThemeProvider } from "styled-components";
import {
  useDeferredShowRef,
  useForkPuzzleForm,
} from "../../../../imports/client/components/fork/puzzleForm";
import type { ModalFormHandle } from "../../../../imports/client/components/ModalForm";
import type { UsePuzzleFormDefaults } from "../../../../imports/client/components/PuzzleFormHelpers";
import { lightTheme } from "../../../../imports/client/theme";

// The add-puzzle page's form: no modal, just the fields, with defaults from
// the bookmarklet's query string
const Form = ({ defaults }: { defaults?: UsePuzzleFormDefaults }) => {
  const { fields } = useForkPuzzleForm({
    huntId: "hunt",
    tags: [],
    onSubmit: () => undefined,
    defaults,
  });
  return <form>{fields}</form>;
};

const renderForm = async (defaults?: UsePuzzleFormDefaults) => {
  render(
    <ThemeProvider theme={lightTheme}>
      <Suspense fallback={null}>
        <Form defaults={defaults} />
      </Suspense>
    </ThemeProvider>,
  );
  const title = await screen.findByLabelText<HTMLInputElement>(
    "Title",
    undefined,
    { timeout: 5000 },
  );
  const changeUrl = (value: string) =>
    fireEvent.change(screen.getByLabelText("URL"), { target: { value } });
  return { title, changeUrl };
};

describe("useForkPuzzleForm", function () {
  this.timeout(10000);

  afterEach(function () {
    cleanup();
  });

  it("guesses a title from the default URL when there's no default title", async function () {
    const { title } = await renderForm({
      title: "",
      url: "https://example.com/puzzles/word-search",
    });
    assert.equal(title.value, "Word Search");
  });

  it("keeps a default title over the URL's guess", async function () {
    const { title, changeUrl } = await renderForm({
      title: "Crossword",
      url: "https://example.com/puzzles/word-search",
    });
    assert.equal(title.value, "Crossword");
    changeUrl("https://example.com/puzzles/sudoku");
    assert.equal(title.value, "Crossword");
  });

  it("lets a new URL replace a title guessed from the default one", async function () {
    const { title, changeUrl } = await renderForm({
      url: "https://example.com/puzzles/word-search",
    });
    changeUrl("https://example.com/puzzles/sudoku");
    assert.equal(title.value, "Sudoku");
  });

  it("offers the functional and content tag pickers", async function () {
    await renderForm();
    assert.exists(screen.getByLabelText("Functional tags"));
    assert.exists(screen.getByLabelText("Content tags"));
  });
});

describe("useDeferredShowRef", function () {
  it("shows a form that mounts after show() was asked for", function () {
    const { result } = renderHook(() => useDeferredShowRef());
    const ref = result.current;
    // What React does as the form mounts and unmounts
    const setForm = (next: ModalFormHandle | null) => {
      ref.current = next;
    };
    const show = () => ref.current?.show();
    const hide = () => ref.current?.hide();
    let shown = 0;
    const form: ModalFormHandle = {
      show: () => {
        shown += 1;
      },
      hide: () => undefined,
    };

    show();
    assert.equal(shown, 0);
    setForm(form);
    assert.equal(shown, 1);
    show();
    assert.equal(shown, 2);

    // A hide before the form is back drops the held show
    setForm(null);
    show();
    hide();
    setForm(form);
    assert.equal(shown, 2);
  });
});
