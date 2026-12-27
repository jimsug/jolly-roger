import { Meteor } from "meteor/meteor";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { assert } from "chai";
import { MemoryRouter } from "react-router";
import sinon from "sinon";
import { ThemeProvider } from "styled-components";
import OwnProfilePage from "../../../../imports/client/components/OwnProfilePage";
import { lightTheme } from "../../../../imports/client/theme";
import setProfilePreferences from "../../../../imports/methods/setProfilePreferences";
import updateProfile from "../../../../imports/methods/updateProfile";
import { LoggedIn } from "../../fork/client/loggedIn";

const user = {
  _id: "profileUser",
  displayName: "Bob",
  dingwords: ["kakuro", "lizard"],
  emails: [{ address: "bob@example.com", verified: true }],
  hunts: [],
} as unknown as Meteor.User;

describe("OwnProfilePage", function () {
  let update: sinon.SinonStub;
  let preferences: sinon.SinonStub;
  beforeEach(function () {
    sinon.stub(Meteor, "user").returns(user);
    update = sinon.stub(updateProfile, "call").callsArg(1);
    preferences = sinon.stub(setProfilePreferences, "call").callsArg(1);
  });
  afterEach(function () {
    cleanup();
    sinon.restore();
  });

  const renderPage = () =>
    render(
      <ThemeProvider theme={lightTheme}>
        <MemoryRouter>
          <OwnProfilePage initialUser={user} />
        </MemoryRouter>
      </ThemeProvider>,
      { wrapper: LoggedIn },
    );

  it("has no Save button", function () {
    renderPage();
    assert.isNull(screen.queryByRole("button", { name: "Save" }));
  });

  it("saves a text field when it loses focus, and only if it changed", async function () {
    renderPage();
    const name = screen.getByLabelText("Display name");
    fireEvent.blur(name);
    assert.isFalse(update.called, "nothing changed");

    fireEvent.change(name, { target: { value: "Bob Smith " } });
    fireEvent.blur(name);
    assert.isTrue(update.calledOnce);
    assert.deepEqual(update.firstCall.args[0], {
      displayName: "Bob Smith",
      phoneNumber: undefined,
      dingwords: ["kakuro", "lizard"],
    });
    await waitFor(() =>
      assert.include(
        screen
          .getAllByRole("status")
          .map((s) => s.textContent)
          .join(" "),
        "Saved",
      ),
    );
    fireEvent.blur(name);
    assert.isTrue(update.calledOnce, "saved already");
  });

  it("saves on Enter, sending what was saved for the other fields", function () {
    renderPage();
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Not saved yet" },
    });
    const dingwords = screen.getByLabelText("Dingwords (comma-separated)");
    fireEvent.change(dingwords, { target: { value: "Kakuro, semaphore,," } });
    fireEvent.keyDown(dingwords, { key: "Enter" });
    assert.isTrue(update.calledOnce);
    assert.deepEqual(update.firstCall.args[0], {
      displayName: "Bob",
      phoneNumber: undefined,
      dingwords: ["kakuro", "semaphore"],
    });
  });

  it("won't save an empty display name, and says so", function () {
    renderPage();
    const name = screen.getByLabelText("Display name");
    fireEvent.change(name, { target: { value: "  " } });
    fireEvent.blur(name);
    assert.isFalse(update.called);
    assert.exists(screen.getByText("Display name must not be empty"));
  });

  it("says when a save failed", async function () {
    update.callsArgWith(1, new Meteor.Error(400, "No good"));
    renderPage();
    const phone = screen.getByLabelText("Phone number (optional)");
    fireEvent.change(phone, { target: { value: "0400 000 000" } });
    fireEvent.blur(phone);
    await waitFor(() =>
      assert.include(
        screen
          .getAllByRole("status")
          .map((s) => s.textContent)
          .join(" "),
        "Saving failed: No good",
      ),
    );
  });

  it("ties each checkbox's help to it", function () {
    renderPage();
    const offsite = screen.getByLabelText("I'm hunting remotely");
    const help = document.querySelector(
      `#${CSS.escape(offsite.getAttribute("aria-describedby") ?? "")}`,
    );
    assert.include(help?.textContent, "sort below the rest of their group");
  });

  it("saves the fork's preferences as they change, on their own", function () {
    renderPage();
    fireEvent.click(screen.getByLabelText("I'm hunting remotely"));
    fireEvent.click(
      screen.getByLabelText("Tell me about board comments on puzzles I'm on"),
    );
    fireEvent.click(screen.getByLabelText(/Match word starts/));
    assert.deepEqual(
      preferences.getCalls().map((call) => call.args[0]),
      [
        { isOffsite: true },
        { boardCommentNotifications: false },
        { dingwordsOpenMatch: true },
      ],
    );
    assert.isFalse(update.called);
  });
});
