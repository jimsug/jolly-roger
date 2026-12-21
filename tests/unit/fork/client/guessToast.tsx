import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { assert } from "chai";
import type { CorrectWithEdit } from "../../../../imports/client/components/fork/notifications/guessToast";
import { CorrectWithEditButton } from "../../../../imports/client/components/fork/notifications/guessToast";

const renderButton = (active: boolean) => {
  const calls: string[] = [];
  const editing: CorrectWithEdit = {
    menuId: "correct-options",
    active,
    backOut: () => calls.push("backOut"),
    toggle: () => calls.push("toggle"),
  };
  render(
    <CorrectWithEditButton
      variant="outline-secondary"
      size="sm"
      onClick={() => calls.push("markCorrect")}
      editing={editing}
    >
      Correct
    </CorrectWithEditButton>,
  );
  return calls;
};

describe("NotificationCenter guess toast's Correct button", function () {
  afterEach(function () {
    cleanup();
  });

  it("marks the guess correct while the edit form is closed", function () {
    const calls = renderButton(false);
    const button = screen.getByRole("button", { name: "Correct" });
    assert.notInclude(button.className, "active");
    fireEvent.click(button);
    assert.deepEqual(calls, ["markCorrect"]);
  });

  it("closes the edit form instead while it's open", function () {
    const calls = renderButton(true);
    const button = screen.getByRole("button", { name: "Correct" });
    assert.include(button.className, "active");
    fireEvent.click(button);
    assert.deepEqual(calls, ["backOut"]);
  });

  it("opens the edit form from its menu", function () {
    const calls = renderButton(false);
    // The split toggle has no accessible name of its own
    fireEvent.click(document.querySelector("#correct-options")!);
    fireEvent.click(screen.getByText(/Correct with edit/));
    assert.deepEqual(calls, ["toggle"]);
  });
});
