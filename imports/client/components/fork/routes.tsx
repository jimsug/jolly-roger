import React from "react";
import type { RouteObject } from "react-router";
import CustomLinkEmbedPage from "../CustomLinkEmbedPage";
import InvitedUserListPage from "../InvitedUserListPage";
import MorePage from "../MorePage";
import NotesPage from "../NotesPage";
import ProfileRedirector from "../ProfileRedirector";

const BoardPage = React.lazy(() => import("../BoardPage"));
const PuzzleHistoryPage = React.lazy(() => import("../PuzzleHistoryPage"));

// The fork's logged-in pages, spread into upstream's route lists in
// ../AuthenticatedRoutes. The public ones are in ./publicRoutes, so nothing
// here is reachable from ../Routes while logged out.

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
