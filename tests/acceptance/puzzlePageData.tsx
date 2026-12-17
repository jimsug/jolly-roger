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
import type React from "react";
import type { NavigateFunction } from "react-router";
import { MemoryRouter, useNavigate } from "react-router";
import FixtureHunt from "../../imports/FixtureHunt";
import Puzzles from "../../imports/lib/models/Puzzles";
import Tags from "../../imports/lib/models/Tags";
import puzzleForPuzzlePage from "../../imports/lib/publications/puzzleForPuzzlePage";
import puzzlesForPuzzleList from "../../imports/lib/publications/puzzlesForPuzzleList";
import addHuntUser from "../../imports/methods/addHuntUser";
import createFixtureHunt from "../../imports/methods/createFixtureHunt";
import provisionFirstUser from "../../imports/methods/provisionFirstUser";
import resetDatabase from "../lib/resetDatabase";
import { stabilize, USER_EMAIL, USER_PASSWORD } from "./lib";

interface DDPMessage {
  msg: string;
  id?: string;
  name?: string;
  params?: unknown[];
}

// The parts of the client's DDP connection the tests watch, which Meteor's
// types leave out: the subscriptions it holds, and what it sends the server
interface ConnectionInternals {
  _subscriptions: Record<
    string,
    { id: string; name: string; params: Record<string, unknown>[] }
  >;
  _send: (msg: DDPMessage, ...rest: unknown[]) => void;
}

if (Meteor.isClient) {
  const Routes: typeof import("../../imports/client/components/Routes").default =
    require("../../imports/client/components/Routes").default;

  const huntId = FixtureHunt._id;
  const puzzle = FixtureHunt.puzzles[0]!;
  // Shares puzzle's group:emotions tag
  const otherPuzzle = FixtureHunt.puzzles[1]!;
  const puzzlePath = (id: string) => `/hunts/${huntId}/puzzles/${id}`;

  const { connection } = Meteor as unknown as {
    connection: ConnectionInternals;
  };
  // This hunt's subscriptions to a publication
  const subscriptionsTo = (name: string) =>
    Object.values(connection._subscriptions).filter(
      (s) => s.name === name && s.params[0]?.huntId === huntId,
    );

  const navigate: React.RefObject<NavigateFunction | null> = {
    current: null,
  };
  const NavigateCapture = () => {
    navigate.current = useNavigate();
    return null;
  };

  describe("puzzle page data", function () {
    before(async function () {
      this.timeout(10000);
      await resetDatabase("puzzle page data");
      await provisionFirstUser.callPromise({
        email: USER_EMAIL,
        password: USER_PASSWORD,
      });
      await promisify(Meteor.loginWithPassword)(USER_EMAIL, USER_PASSWORD);
      await createFixtureHunt.callPromise();
      await addHuntUser.callPromise({ huntId, email: USER_EMAIL });
    });

    const settle = () =>
      act(async () => {
        await stabilize();
      });

    afterEach(async function () {
      cleanup();
      navigate.current = null;
      await settle();
    });

    // A tag chip on the page, once the page has loaded enough to show it
    const findTag = (container: HTMLElement, name: string) =>
      waitFor(
        () => {
          const element = container.querySelector(`[data-tag-name="${name}"]`);
          assert.exists(element);
          return element;
        },
        { timeout: 20000 },
      );

    // Opens the first puzzle in a fresh tab: no puzzle list first
    const openPuzzle = async () => {
      const view = render(
        <MemoryRouter initialEntries={[puzzlePath(puzzle._id)]}>
          <NavigateCapture />
          <Routes />
        </MemoryRouter>,
      );
      await settle();
      // Only the first puzzle has this one
      await findTag(view.container, "group:anger");
      return view;
    };

    it("has the hunt's puzzles and tags when opened directly", async function () {
      this.timeout(30000);
      const view = await openPuzzle();

      assert.sameMembers(
        await Puzzles.find({ hunt: huntId }).mapAsync((p) => p._id),
        FixtureHunt.puzzles.map((p) => p._id),
      );
      assert.sameMembers(
        await Tags.find({ hunt: huntId }).mapAsync((t) => t._id),
        FixtureHunt.tags.map((t) => t._id),
      );

      // A tag's related puzzles, which need both
      const tag = await findTag(view.container, "group:emotions");
      await act(async () => {
        fireEvent.click(tag);
        await stabilize();
      });
      const popover = await screen.findByRole("tooltip");
      assert.exists(within(popover).getByText(otherPuzzle.title));
    });

    it("keeps the hunt's puzzles and tags subscribed when switching puzzles", async function () {
      this.timeout(30000);
      const view = await openPuzzle();

      const huntSubs = subscriptionsTo(puzzlesForPuzzleList.name);
      assert.lengthOf(huntSubs, 1);
      assert.deepEqual(huntSubs[0]!.params, [
        { huntId, includeDeleted: false },
      ]);
      assert.deepEqual(
        subscriptionsTo(puzzleForPuzzlePage.name).map((s) => s.params),
        [[{ puzzleId: puzzle._id, huntId }]],
      );

      // Watch what goes to the server while the page moves to another puzzle
      const sent: DDPMessage[] = [];
      const send = connection._send;
      connection._send = function (this: unknown, msg, ...rest) {
        sent.push(msg);
        send.call(this, msg, ...rest);
      };
      try {
        await act(async () => {
          await navigate.current!(puzzlePath(otherPuzzle._id));
          await stabilize();
        });
        // Only the second puzzle has this one
        await findTag(view.container, "group:joy");
      } finally {
        connection._send = send;
      }

      // The puzzle's own subscription is made again, but the hunt-level one
      // isn't touched
      const subscribed = sent.filter((m) => m.msg === "sub").map((m) => m.name);
      assert.include(subscribed, puzzleForPuzzlePage.name);
      assert.notInclude(subscribed, puzzlesForPuzzleList.name);
      assert.notInclude(
        sent.filter((m) => m.msg === "unsub").map((m) => m.id),
        huntSubs[0]!.id,
      );
      assert.deepEqual(
        subscriptionsTo(puzzlesForPuzzleList.name).map((s) => s.id),
        [huntSubs[0]!.id],
      );
      assert.deepEqual(
        subscriptionsTo(puzzleForPuzzlePage.name).map((s) => s.params),
        [[{ puzzleId: otherPuzzle._id, huntId }]],
      );
    });
  });
}
