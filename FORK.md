# This fork

jimsug/jolly-roger is a fork of
[deathandmayhem/jolly-roger](https://github.com/deathandmayhem/jolly-roger),
and Palindrome-Puzzles/jolly-roger merges from it. This file is the fork's
own: it says what the fork adds, where that code lives, and how to take
upstream's changes. Upstream's README, DEVELOPMENT and docs describe the rest.

## What the fork adds

- **Chat.** Link another puzzle by typing `!` and part of its title, reply to
  a message, react with an emoji, and pin a message so it stays at the top of
  the chat. A minimised chat rolls new messages past as toasts and counts them
  on the restore button. A Highlights list collects replies to you, mentions,
  pins and system messages.
- **Tags.** Renaming a tag can keep the old name as an alias, so either name
  finds the same tag, and renaming onto another tag's name merges the two.
  Server-wide synonyms (set on the Setup page) file `loc:` and `location:`
  under `where:` and a bare `stuck` under `is:stuck`. `group:`, `meta-for:`
  and `where:` show icons, the puzzle list has priority, stuck and meta
  columns, and admins set the tags new hunts start with.
- **Dingwords.** Whole words or phrases by default (or word starts, chosen in
  the profile), dings when someone adds a matching tag, and per-puzzle mutes
  from the notification itself. Voice dingwords (docs/voice-dingwords.md)
  transcribe opted-in speakers on their own device.
- **Puzzles.** Notes posted from each sheet by a script (the Notes page),
  unlockable puzzles with interest votes, an expected answer count of -1 for
  unknown, titles guessed from URLs, a document cache so new puzzles get a
  sheet at once (docs/fork-google-drive.md).
- **Hunts.** Archived hunts, a custom nav link, a More page, a separate
  Discord channel for new puzzles, invitations only for hunt owners unless the
  hunt allows more, and guess alerts on by default only for assigned
  operators and admins.
- **Presence.** Who is online, away or on each puzzle, a hunter column on the
  puzzle list, and a puzzle history page.
- **Boards.** Hunt and puzzle boards on an external board service
  (docs/board-provider.md, docs/puzzle-boards.md).
- **Calls.** Call controls in every tab's navbar, push-to-talk and the media
  key for mute.
- **Browser extension.** In `extension/`, a separate npm package with its own
  lockfile: install and build it there with plain `npm` (`npm install`,
  `npm run build`); `npm run lint` there uses the root's configs, so run
  `meteor npm install` at the top level first. build-extension.yml lints and
  builds it on pushes to `main` that touch it and publishes a release for each
  `v1.2.3` tag. See extension/README.md.

## Where fork code lives

Fork code sits in fork-owned files so upstream's changes merge cleanly.
Upstream files keep only small seams (an import, a spread, a slot, a hook
call).

| What                                                  | Where                                                                                      | Seam in upstream's files                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Server methods, publications, hooksets, daemons, jobs | `imports/server/fork/` (`index.ts` lists them)                                             | one import at the end of `server/main.ts`                  |
| Keyless API routes, extension routes                  | `imports/server/fork/api/`                                                                 | two `api.use` lines in `imports/server/api.ts`             |
| Migrations                                            | `imports/server/fork/migrations/`, own registry (`jr_fork_migrations`, numbered from 1)    | one import in `server/main.ts`, ahead of upstream's runner |
| Checks before and steps after upstream methods        | `registerMethodGuard` / `registerMethodAfterStep` in `imports/server/fork/methodGuards.ts` | two lines in `imports/server/methods/defineMethod.ts`      |
| Model fields, settings, document providers            | `imports/lib/fork/*Fields.ts`, `settingsVariants.ts`, `documentProviders.ts`               | a spread on the first line of each upstream schema         |
| Indexes on upstream models                            | `imports/server/fork/indexes.ts`                                                           | none                                                       |
| Feature flags                                         | `imports/lib/fork/featureFlags.ts`                                                         | a spread after `"test"` in `FeatureFlags.ts`               |
| Permission defaults and helpers                       | `imports/lib/fork/permissions.ts` (overrides upstream's invite defaults at load)           | none                                                       |
| Dingword matching                                     | `imports/lib/fork/dingwordMatch.ts`                                                        | `ChatNotificationHooks` swaps in the fork's recipients     |
| Account merges, hunt purges                           | `imports/server/fork/mergeUsers.ts`, `purgeHunt.ts`                                        | spreads and step calls in the two jobs                     |
| New hunts                                             | `imports/server/fork/hunts.ts`                                                             | three calls in `createHunt.ts`                             |
| Strings                                               | `imports/locales/fork/{en,zh}.json`, laid over upstream's at startup                       | none                                                       |
| Client setup                                          | `imports/client/fork/index.ts`                                                             | one import in `client/main.ts`                             |
| Routes                                                | `imports/client/components/fork/routes.tsx`, `publicRoutes.tsx`                            | spreads in `AuthenticatedRoutes.tsx` and `Routes.tsx`      |
| Components and hooks                                  | `imports/client/components/fork/<area>/`, `imports/client/hooks/fork/`                     | slots and hook calls                                       |
| Tests                                                 | `tests/fork/{server,client}-main.ts`, `tests/unit/fork/`, `tests/acceptance/fork/`         | one import at the end of each upstream test main           |

Rules for new work: put it in fork files; don't rename, move or delete
upstream code or change upstream signatures; where upstream has the thing, use
it and add to it.

## What the fork replaces, and has to port by hand

These upstream pieces are bypassed rather than extended, so upstream's
changes to them don't reach the fork on their own. Check each one's upstream
diff at every merge:

- `imports/lib/dingwordLogic.ts`: upstream's matching still runs in
  `ChatNotificationHooks`, but the fork's recipients (from
  `imports/lib/fork/dingwordMatch.ts`, with mutes and thread and card
  audiences) replace its matches. Upstream's tokenizer (#3492) has landed;
  typed chat should move onto it with the "Match start" setting as a thin
  layer, and the fork should only add its extra recipients.
- Upstream's dingword digest (#3456) in `NotificationCenter.tsx`:
  `forkChatToasts` (`fork/notifications`) gives every chat notification its
  own toast, as the fork's carry mutes, thread replies and voice and
  board-comment reasons. A digest could group on the `dingwords`,
  `mentioned` and `reason` fields the fork already stores.
- `Subscribers.publications.fetch` and `inc`: the puzzle page, chat people
  and the puzzle list use the fork's `subscribers.inc`, `fetch` and
  `fetchAll` in `imports/server/subscribers.ts`, which carry visibility,
  side and focus. Only upstream's delete modal uses its typed `fetch`.
- `usePuzzleForm` in `imports/client/components/PuzzleFormHelpers.tsx`: the
  puzzle modal and `/add-puzzle` use the fork's `useForkPuzzleForm`, which
  can't wrap upstream's hook as it stands (that needs a small upstream PR).
- `imports/client/components/HuntNav.tsx`: the fork shows its own bar
  (`fork/huntNav/useForkHuntNav.tsx`) in place of upstream's items, so new
  upstream nav items need adding there.
- `DEFAULT_PERMISSION_LEVELS`: the fork lays its invite defaults over it at
  load.
- Chat edit and delete in `PuzzlePage.tsx`: upstream's buttons, inline
  editor and delete dialog still compile, but the fork's hover pill, editor
  and dialog (`imports/client/components/fork/chat/`) take their place.
- The guess modal's direction and confidence sliders in `PuzzlePage.tsx`: the
  fork's `ForkGuessLevelInputs` replaces them.
- `imports/server/sendChatMessageInternal.ts`: system messages use upstream's;
  the fork's senders (threads, pins, comments) use
  `imports/server/fork/chat/sendChatMessageWithThreads.ts`.
- `imports/client/theme.ts`: the fork's colours are spread in from
  `imports/client/fork/themeColors.ts`; upstream's keys are untouched.

## Upstream work in flight, and what each will need

As of December 2026. Trial merges of each PR (landed on upstream's main, then
merged into the fork) give only these conflicts:

- **#3456 dingword digest** and **#3492 dingword tokenizer** merged in
  December 2026; the digest is kept out (see above). Still to do: move typed
  chat onto `splitWords`/`matchingDingwords` with "Match start" as a thin
  layer (whole-word mode quotes unquoted dingwords before matching), and keep
  voice folding and aliases in `fork/dingwordMatch.ts`.
- **#3489 liqe search** (2 files): `imports/client/fork/search.ts` stops
  compiling, as `compilePuzzleMatcher` takes a parsed query; port the fork's
  viewer-name, synonym and lock matching onto the query schema.
  `HuntTagManagerPage.tsx` and the lockfile conflict.
- **#2773 tailwind** (draft, 13 files): mostly the files it rewrites (App's
  navbar, HuntNav, the profile page, overlays). The fork's profile pieces
  (`fork/profile/`) are separate components meant to drop into its sections,
  inside a `bootstrap-page` wrapper until ported.
- **#3313 attention tracking** (merged): fork migration 9 switches it off on
  existing servers. The fork's presence (`subscribers.ts`, `UserStatuses`) can
  move onto `AttentionStates` once it's on.

## Taking upstream's changes

1. `git fetch upstream`, branch off `main`, `git merge upstream/main`
   (rerere is on, so earlier resolutions come back).
2. Resolve. Upstream migrations keep upstream's numbers; fork migrations
   never move. If upstream added a feature flag, model field or route next to
   a fork spread, keep both.
3. Check the "replaces" list above against upstream's diff.
4. `meteor npm ci`, `meteor types`, `npm run lint`, `npx tsc -b`, and the full
   suite (`TEST_BROWSER_DRIVER=playwright meteor test --full-app --once
   --driver-package meteortesting:mocha --port <free port>`). Bump a doc's
   `updated:` (a full timestamp) if lint:docs says a file it lists changed.
5. Open a PR on the fork and let CI pass before merging; merging to `main`
   deploys. Palindrome then merges the fork's `main`.
