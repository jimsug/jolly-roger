import React, { Suspense, useEffect } from "react";
import type { RouteObject } from "react-router";
import { Navigate, useRoutes } from "react-router";
import { ThemeProvider } from "styled-components";
import { useMediaQuery } from "usehooks-ts";
import { BreadcrumbsProvider } from "../hooks/breadcrumb";
import { useAppThemeState } from "../hooks/persisted-state";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { darkTheme, lightTheme } from "../theme";
import AddPuzzlePage from "./AddPuzzlePage";
import AllProfileListPage from "./AllProfileListPage";
import AnnouncementsPage from "./AnnouncementsPage";
import {
  AuthenticatedPage,
  PublicPage,
  UnauthenticatedPage,
} from "./authentication";
import CustomLinkEmbedPage from "./CustomLinkEmbedPage";
import EnrollForm from "./EnrollForm";
import ExtensionPrivacyPolicy from "./ExtensionPrivacyPolicy";
import FirehosePage from "./FirehosePage";
import FirstUserForm from "./FirstUserForm";
import ForgotPasswordForm from "./ForgotPasswordForm";
import GuessQueuePage from "./GuessQueuePage";
import HuntApp from "./HuntApp";
import HuntersApp from "./HuntersApp";
import HuntListApp from "./HuntListApp";
import HuntListPage from "./HuntListPage";
import HuntProfileListPage from "./HuntProfileListPage";
import HuntTagManagerPage from "./HuntTagManagerPage";
import InvitedUserListPage from "./InvitedUserListPage";
import JoinHunt from "./JoinHunt";
import Loading from "./Loading";
import LoginForm from "./LoginForm";
import MorePage from "./MorePage";
import NotesPage from "./NotesPage";
import PasswordResetForm from "./PasswordResetForm";
import ProfilePage from "./ProfilePage";
import ProfileRedirector from "./ProfileRedirector";
import PuzzleListPage from "./PuzzleListPage";
import PuzzlePage from "./PuzzlePage";
import RootRedirector from "./RootRedirector";
import UserInvitePage from "./UserInvitePage";
import UsersApp from "./UsersApp";
import VerifyEmailPage from "./VerifyEmailPage";

const BoardPage = React.lazy(() => import("./BoardPage"));
const HuntEditPage = React.lazy(() => import("./HuntEditPage"));
const SetupPage = React.lazy(() => import("./SetupPage"));
const RTCDebugPage = React.lazy(() => import("./RTCDebugPage"));
const PuzzleHistoryPage = React.lazy(() => import("./PuzzleHistoryPage"));
const WhiteboardPage = React.lazy(() => import("./WhiteboardPage"));

/* Authenticated routes - if user not logged in, get redirected to /login */
export const AuthenticatedRouteList: RouteObject[] = [
  {
    path: "/hunts",
    element: <HuntListApp />,
    children: [
      { path: "addpuzzle", element: <AddPuzzlePage /> },
      {
        path: ":huntId",
        element: <HuntApp />,
        children: [
          { path: "announcements", element: <AnnouncementsPage /> },
          { path: "firehose", element: <FirehosePage /> },
          { path: "guesses", element: <GuessQueuePage /> },
          {
            path: "hunters",
            element: <HuntersApp />,
            children: [
              { path: "", element: <HuntProfileListPage /> },
              { path: "invite", element: <UserInvitePage /> },
              { path: ":userId", element: <ProfilePage /> },
            ],
          },
          { path: "puzzles/:puzzleId", element: <PuzzlePage /> },
          { path: "puzzles", element: <PuzzleListPage /> },
          { path: "tags", element: <HuntTagManagerPage /> },
          { path: "notes", element: <NotesPage /> },
          { path: "whiteboard", element: <WhiteboardPage /> },
          { path: "board", element: <BoardPage /> },
          { path: "custom-link", element: <CustomLinkEmbedPage /> },
          { path: "more", element: <MorePage /> },
          { path: "edit", element: <HuntEditPage /> },
          { path: "", element: <Navigate to="puzzles" replace /> },
        ],
      },
      { path: "new", element: <HuntEditPage /> },
      { path: "", element: <HuntListPage /> },
    ],
  },
  { path: "/profile", element: <ProfileRedirector /> },
  { path: "/history", element: <PuzzleHistoryPage /> },
  {
    path: "/users",
    element: <UsersApp />,
    children: [
      { path: "invited", element: <InvitedUserListPage /> },
      { path: ":userId", element: <ProfilePage /> },
      { path: "", element: <AllProfileListPage /> },
    ],
  },
  { path: "/setup", element: <SetupPage /> },
  { path: "/rtcdebug", element: <RTCDebugPage /> },
].map((r) => {
  return Object.assign(r, {
    element: <AuthenticatedPage>{r.element}</AuthenticatedPage>,
  });
});

/* Unauthenticated routes - if user already logged in, get redirected to /hunts */
export const UnauthenticatedRouteList: RouteObject[] = [
  { path: "/login", element: <LoginForm /> },
  { path: "/forgot-password", element: <ForgotPasswordForm /> },
  { path: "/reset-password/:token", element: <PasswordResetForm /> },
  { path: "/enroll/:token", element: <EnrollForm /> },
  { path: "/create-first-user", element: <FirstUserForm /> },
].map((r) => {
  return Object.assign(r, {
    element: <UnauthenticatedPage>{r.element}</UnauthenticatedPage>,
  });
});

/* Public routes - rendered the same whether or not the user is logged in */
export const PublicRouteList: RouteObject[] = [
  { path: "/extension-privacy-policy", element: <ExtensionPrivacyPolicy /> },
].map((r) => {
  return Object.assign(r, {
    element: <PublicPage>{r.element}</PublicPage>,
  });
});

export const RouteList: RouteObject[] = [
  /* Index redirect */
  {
    path: "/",
    element: <RootRedirector />,
  },
  ...PublicRouteList,
  ...AuthenticatedRouteList,
  ...UnauthenticatedRouteList,
  // JoinHunt handles both authenticated and unauthenticated users.
  // Authenticated users are presented with a single button to join the hunt.
  // Unauthenticated users are presented with a login or account provisioning
  // flow that depends on the invitation code.
  { path: "/join/:invitationCode", element: <JoinHunt /> },
  { path: "/verify-email/:token", element: <VerifyEmailPage /> },
];

const Routes = React.memo(() => {
  useDocumentTitle("Jolly Roger");

  const routes = useRoutes(RouteList);
  const [appTheme] = useAppThemeState();
  const systemPrefersDark = useMediaQuery("(prefers-color-scheme: dark)");
  const effectiveTheme =
    appTheme === "auto" ? (systemPrefersDark ? "dark" : "light") : appTheme;
  const theme = effectiveTheme === "dark" ? darkTheme : lightTheme;

  useEffect(() => {
    const body = document.body;
    body.dataset.bsTheme = effectiveTheme ?? "light";
    return () => {
      delete body.dataset.bsTheme;
    };
  }, [effectiveTheme]);

  return (
    <ThemeProvider theme={theme}>
      <BreadcrumbsProvider>
        <Suspense fallback={<Loading />}>{routes}</Suspense>
      </BreadcrumbsProvider>
    </ThemeProvider>
  );
});

export default Routes;
