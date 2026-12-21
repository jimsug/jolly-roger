import React from "react";
import type { RouteObject } from "react-router";
import CustomLinkEmbedPage from "../CustomLinkEmbedPage";
import ExtensionPrivacyPolicy from "../ExtensionPrivacyPolicy";
import InvitedUserListPage from "../InvitedUserListPage";
import MorePage from "../MorePage";
import NotesPage from "../NotesPage";
import ProfileRedirector from "../ProfileRedirector";
import PublicPage from "./PublicPage";

const BoardPage = React.lazy(() => import("../BoardPage"));
const PuzzleHistoryPage = React.lazy(() => import("../PuzzleHistoryPage"));

// The fork's pages, spread into upstream's route lists in ../Routes

// Under /hunts/:huntId
export const forkHuntRoutes: RouteObject[] = [
  { path: "notes", element: <NotesPage /> },
  { path: "board", element: <BoardPage /> },
  { path: "custom-link", element: <CustomLinkEmbedPage /> },
  { path: "more", element: <MorePage /> },
];

// At the top level, for logged-in users
export const forkAuthenticatedRoutes: RouteObject[] = [
  { path: "/profile", element: <ProfileRedirector /> },
  { path: "/history", element: <PuzzleHistoryPage /> },
];

// Under /users
export const forkUserRoutes: RouteObject[] = [
  { path: "invited", element: <InvitedUserListPage /> },
];

// Rendered the same whether or not the user is logged in
export const forkPublicRoutes: RouteObject[] = [
  { path: "/extension-privacy-policy", element: <ExtensionPrivacyPolicy /> },
].map((r) =>
  Object.assign(r, {
    element: <PublicPage>{r.element}</PublicPage>,
  }),
);
