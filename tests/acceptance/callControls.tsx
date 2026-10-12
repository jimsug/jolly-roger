import { promisify } from "node:util";
import { Meteor } from "meteor/meteor";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { assert } from "chai";
import { MemoryRouter } from "react-router";
import FixtureHunt from "../../imports/FixtureHunt";
import Peers from "../../imports/lib/models/mediasoup/Peers";
import addHuntUser from "../../imports/methods/addHuntUser";
import createFixtureHunt from "../../imports/methods/createFixtureHunt";
import provisionFirstUser from "../../imports/methods/provisionFirstUser";
import resetDatabase from "../lib/resetDatabase";
import { stabilize, USER_EMAIL, USER_PASSWORD } from "./lib";

if (Meteor.isClient) {
  const Routes: typeof import("../../imports/client/components/Routes").default =
    require("../../imports/client/components/Routes").default;
  const {
    BrowserCallTab,
  }: typeof import("../../imports/client/browserCall") = require("../../imports/client/browserCall");
  const {
    BrowserCallTabContext,
  }: typeof import("../../imports/client/hooks/useBrowserCall") = require("../../imports/client/hooks/useBrowserCall");

  const huntId = FixtureHunt._id;
  const puzzle = FixtureHunt.puzzles[0]!;
  const puzzlePath = `/hunts/${huntId}/puzzles/${puzzle._id}`;
  const otherPuzzle = FixtureHunt.puzzles[1]!;

  // The test runs in one browser page, so the "other tab" is a second copy
  // of the app rendered in the same document with a channel end of its own.
  // The two ends are real BroadcastChannels, which deliver to every other
  // channel object in the document as they would to another tab.
  describe("call controls in every tab", function () {
    let otherTab: InstanceType<typeof BrowserCallTab> | undefined;

    before(async function () {
      this.timeout(10000);
      await resetDatabase("call controls");
      await provisionFirstUser.callPromise({
        email: USER_EMAIL,
        password: USER_PASSWORD,
      });
      await promisify(Meteor.loginWithPassword)(USER_EMAIL, USER_PASSWORD);
      await createFixtureHunt.callPromise();
      await addHuntUser.callPromise({ huntId, email: USER_EMAIL });
    });

    beforeEach(function () {
      // The test browser has no microphone, so joining captures a silent
      // stream instead
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        value: () =>
          Promise.resolve(
            new AudioContext().createMediaStreamDestination().stream,
          ),
        configurable: true,
        writable: true,
      });
    });

    afterEach(function () {
      cleanup();
      delete (navigator.mediaDevices as { getUserMedia?: unknown })
        .getUserMedia;
      otherTab?.close();
      otherTab = undefined;
    });

    const settle = () =>
      act(async () => {
        await stabilize();
      });
    const click = (element: Element) =>
      act(async () => {
        fireEvent.click(element);
        await stabilize();
      });
    const chipIn = (container: HTMLElement) =>
      within(container).queryByRole("region", { name: /^Call controls for/ });

    it("mutes and hangs up from another tab", async function () {
      this.timeout(60000);

      // The owning tab: the puzzle page that joins the call
      const owner = render(
        <MemoryRouter initialEntries={[puzzlePath]}>
          <Routes />
        </MemoryRouter>,
      );
      await settle();
      await click(
        await within(owner.container).findByRole(
          "button",
          { name: "Start audio call" },
          { timeout: 20000 },
        ),
      );
      await within(owner.container).findByRole(
        "button",
        { name: "Leave call" },
        { timeout: 20000 },
      );
      // Its full panel is in the chat sidebar, so no chip there
      assert.isNull(chipIn(owner.container));

      // Another tab of the same browser, on the hunt's puzzle list
      otherTab = new BrowserCallTab();
      const mirror = render(
        <BrowserCallTabContext value={otherTab}>
          <MemoryRouter initialEntries={[`/hunts/${huntId}/puzzles`]}>
            <Routes />
          </MemoryRouter>
        </BrowserCallTabContext>,
      );
      await settle();
      const chip = await within(mirror.container).findByRole(
        "region",
        { name: /^Call controls for/ },
        { timeout: 20000 },
      );
      // Mute from the mirror: the owner carries it out and the mirror shows
      // the result once the owner's state comes back
      await click(within(chip).getByRole("button", { name: "Mute" }));
      await within(chip).findByRole("button", { name: "Unmute" });
      await waitFor(
        async () => {
          const peer = await Peers.findOneAsync({ call: puzzle._id });
          assert.isTrue(peer?.muted);
        },
        { timeout: 10000 },
      );

      // The pill's tooltip and the popover say where the call is
      fireEvent.mouseOver(chip);
      const tip = await screen.findByRole("tooltip");
      assert.include(tip.textContent, puzzle.title);
      assert.include(tip.textContent, "In another tab");
      fireEvent.mouseOut(chip);
      await click(within(chip).getByRole("button", { name: "Call details" }));
      const popover = await screen.findByRole("dialog", {
        name: puzzle.title,
      });
      assert.exists(within(popover).getByText("In another tab"));
      assert.exists(within(popover).getByText(/\(you\)$/));
      await click(within(chip).getByRole("button", { name: "Call details" }));
      // The pill's own button hangs up
      await click(within(chip).getByRole("button", { name: "Leave call" }));
      await within(owner.container).findByRole(
        "button",
        { name: "Start audio call" },
        { timeout: 20000 },
      );
      await waitFor(() => assert.isNull(chipIn(mirror.container)));
    });

    it("asks before joining from the minimised bar while another tab holds a call", async function () {
      this.timeout(60000);

      const owner = render(
        <MemoryRouter initialEntries={[puzzlePath]}>
          <Routes />
        </MemoryRouter>,
      );
      await settle();
      await click(
        await within(owner.container).findByRole(
          "button",
          { name: "Start audio call" },
          { timeout: 20000 },
        ),
      );
      await within(owner.container).findByRole(
        "button",
        { name: "Leave call" },
        { timeout: 20000 },
      );

      // Another tab on a different puzzle, with its chat minimised so the
      // only Join is the one on the minimised bar
      otherTab = new BrowserCallTab();
      const mirror = render(
        <BrowserCallTabContext value={otherTab}>
          <MemoryRouter
            initialEntries={[`/hunts/${huntId}/puzzles/${otherPuzzle._id}`]}
          >
            <Routes />
          </MemoryRouter>
        </BrowserCallTabContext>,
      );
      await settle();
      await within(mirror.container).findByRole(
        "region",
        { name: /^Call controls for/ },
        { timeout: 20000 },
      );
      await click(
        await within(mirror.container).findByRole(
          "button",
          { name: "Minimize chat" },
          { timeout: 20000 },
        ),
      );
      const join = await within(mirror.container).findByRole("button", {
        name: "Start audio call",
      });

      // Join asks first; cancelling leaves the call where it is
      await click(join);
      const prompt = (await screen.findByText("Join this call?")).closest(
        ".modal",
      );
      assert.exists(prompt);
      assert.include(
        within(prompt as HTMLElement).getByText(/in another tab/).textContent,
        puzzle.title,
      );
      await click(
        within(prompt as HTMLElement).getByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => assert.isNull(screen.queryByText("Join this call?")));
      assert.exists(
        within(owner.container).getByRole("button", { name: "Leave call" }),
      );
      assert.exists(
        within(mirror.container).getByRole("button", {
          name: "Start audio call",
        }),
      );

      // Confirming hangs the other tab's call up
      await click(join);
      await click(
        await screen.findByRole("button", { name: "Leave it and join" }),
      );
      await within(owner.container).findByRole(
        "button",
        { name: "Start audio call" },
        { timeout: 20000 },
      );
    });
  });
}
