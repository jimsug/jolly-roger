import type { RouteObject } from "react-router";
import ExtensionPrivacyPolicy from "../ExtensionPrivacyPolicy";
import PublicPage from "./PublicPage";

// Rendered the same whether or not the user is logged in, spread into
// upstream's route list in ../Routes
export const forkPublicRoutes: RouteObject[] = [
  { path: "/extension-privacy-policy", element: <ExtensionPrivacyPolicy /> },
].map((r) =>
  Object.assign(r, {
    element: <PublicPage>{r.element}</PublicPage>,
  }),
);
