import { promisify } from "node:util";
import { Meteor } from "meteor/meteor";
import { act, render } from "@testing-library/react";
import { assert } from "chai";
import type React from "react";
import type { Location } from "react-router";
import {
  MemoryRouter,
  Routes as ReactRouterRoutes,
  Route,
  useLocation,
} from "react-router";
import provisionFirstUser from "../../../imports/methods/provisionFirstUser";
import resetDatabase from "../../lib/resetDatabase";
import { stabilize, USER_EMAIL, USER_PASSWORD } from "../lib";

// The fork's public pages (imports/client/components/fork/publicRoutes) render the
// same, without a redirect, whether or not anyone is logged in
if (Meteor.isClient) {
  const Routes: typeof import("../../../imports/client/components/Routes").default =
    require("../../../imports/client/components/Routes").default;
  const {
    forkPublicRoutes,
  }: typeof import("../../../imports/client/components/fork/publicRoutes") = require("../../../imports/client/components/fork/publicRoutes");

  const location: React.RefObject<Location | null> = { current: null };
  const LocationCapture = () => {
    location.current = useLocation();
    return null;
  };

  const rendersWithoutRedirect = (path: string) => {
    it(`works for path ${path}`, async function () {
      const { container } = render(
        <MemoryRouter initialEntries={[path]}>
          <Routes />
          <ReactRouterRoutes>
            <Route path="*" element={<LocationCapture />} />
          </ReactRouterRoutes>
        </MemoryRouter>,
      );
      await act(async () => {
        await stabilize();
      });
      assert.equal(location.current?.pathname, path);
      assert.isNotNull(
        container.querySelector("h1"),
        "The page should render its content",
      );
    });
  };

  describe("fork public routes", function () {
    before(async function () {
      this.timeout(5000);
      await resetDatabase("fork public routes");
      await provisionFirstUser.callPromise({
        email: USER_EMAIL,
        password: USER_PASSWORD,
      });
    });

    afterEach(function () {
      location.current = null;
    });

    const paths = forkPublicRoutes.map((route) => route.path!);

    describe("when logged out", function () {
      before(async function () {
        await promisify(Meteor.logout)();
      });
      paths.forEach(rendersWithoutRedirect);
    });

    describe("when logged in", function () {
      before(async function () {
        await promisify(Meteor.loginWithPassword)(USER_EMAIL, USER_PASSWORD);
      });
      paths.forEach(rendersWithoutRedirect);
    });
  });
}
