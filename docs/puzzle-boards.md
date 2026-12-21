---
files:
  - imports/client/boardFrame.ts
  - imports/client/components/CallSection.tsx
  - imports/client/components/ChatPeople.tsx
  - imports/client/components/PersonActions.tsx
  - imports/client/components/fork/call/PeerExtras.tsx
  - imports/client/components/PuzzleDocuments.tsx
  - imports/client/components/PuzzlePage.tsx
  - imports/client/components/fork/puzzlePage/ForkMetadataLinks.tsx
  - imports/client/components/fork/puzzlePage/ForkPuzzlePageContext.tsx
  - imports/client/components/fork/puzzlePage/usePuzzleBoardSides.ts
  - imports/client/components/puzzleSides.ts
  - imports/client/hooks/fork/persistedState.ts
  - imports/server/methods/deleteBoard.ts
  - imports/server/methods/destroyPuzzle.ts
  - imports/server/methods/ensureBoard.ts
  - imports/server/methods/undestroyPuzzle.ts
  - imports/server/subscribers.ts
updated: 2026-12-21T07:36:00Z
---

# Puzzle boards

A puzzle can have a board on the board service (hunt-board) as well as its
sheet, for puzzles that want drawing, notes and lines rather than cells.
`ensureBoard` and `boardToken` take a puzzle, a puzzle's board is one of
its `Documents`, its comments live in the puzzle's own chat, and
hunt-board makes an empty board per puzzle scope, without the hunt board's
controls for cards, rounds and feeders. On top of that: adding one,
switching between it and the sheet, seeing who's where, and keeping open
boards cheap.

Hosted excalidraw.com was tried first and dropped: it turns live
collaboration off inside an iframe, so it can only be a link out.

## Adding and removing

- Operators add a puzzle's board, as they add its sheet: an "Add board"
  button on the puzzle page calls `ensureBoard` with the puzzle. Not on an
  archived hunt, and not on the hunt board's hidden whiteboard puzzle
  (`ensureBoard` doesn't refuse that today; it should, like every other
  puzzle-changing method).
- Adding one posts a system message in the puzzle's chat ("Alice added a
  board"), so people already on the puzzle find out.
- A board is only deleted with its puzzle, and the way a sheet is: a soft
  delete that undestroy brings back. Replacing a puzzle doesn't move its
  board.
- `disable.board` hides puzzle boards as well as the hunt board.

## Switching

- With a board, the metadata bar gets a Sheet | Board switch. Sheet-only
  buttons (insert image, copy sheet link) show only while the sheet does.
- The first time someone opens a puzzle, it shows the side with more
  active people on it, else the sheet. After that it remembers their last
  choice, per puzzle.
- "Show on board" in chat switches to the board and focuses the comment.
  Links to a comment (firehose, history, notifications) open the puzzle on
  its board at the comment; a link can also name a side (`?doc=board`).
- Phones get Sheet | Board | Chat. The board is comment-only below 576px,
  as the hunt board is.

## Loading and sleeping

For the side not being shown, on puzzles with both, the sheet and the
board are treated alike:

- Hovering anything that could show it (the switch, "Go to" in an
  avatar's popover, "Show on board") loads it hidden. A preload that's
  never shown is dropped after 60 seconds.
- Once it has been shown, it sleeps 5 minutes after the person switches
  away from it: its iframe is removed, closing its connection and stopping
  any token refreshes. Showing it again loads it again.

For the side being shown, they differ:

- A sheet never sleeps. A background browser tab keeps its sheet loaded,
  as it does today.
- A board in a browser tab that's been hidden for 5 minutes sleeps: its
  iframe is removed and the board's place says "Paused while this tab is
  in the background. It picks up again when you come back." When the tab
  is shown again the board reloads on its own ("Opening the board..." until
  it has loaded). Nobody has to press anything.

The side not shown is `display: none`, so a sheet loading behind the board
can't take focus from it. Its focus guard (`DocumentDisplay`) stands down a
few seconds after the sheet loads either way. Not yet tried against real
Google Sheets.

## Who's where

Presence is per puzzle (page open, visible or not, in the call, or
interacted with), and on a puzzle with a board it carries a side:

- Each puzzle-page tab reports which side it's showing and when it last had
  focus (`document.hasFocus()` stays true when focus is inside an iframe).
  Writes are throttled, a few seconds per tab at most.
- Someone with the puzzle in several tabs is shown on the side of the tab
  they focused most recently, else the one made visible most recently. A
  side asleep because they switched away doesn't count; a board asleep in
  a background tab still does (it's the side they'll come back to), with
  the idle or away dot saying they're not there now.
- `computePuzzleViewers` splits viewers by side; the puzzle list and the
  hunt board's cards keep using the totals.
- Someone who opens a board's hunt-board URL directly isn't seen, as with a
  sheet opened outside Jolly Roger. The puzzle page doesn't offer a
  standalone board link.
- Presence reaches other viewers in batches: `subscribers.fetch`,
  `subscribers.fetchAll`, `subscribers.counts` and
  `UserStatuses.publications.forHunt` send each subscriber what changed at
  most once a second (`BatchedPublisher`), with each person's changes
  folded together, so an arrival or a switch of side can show up to a
  second late. The first snapshot on subscribing isn't held back.

### In the chat section

Only on puzzles with a board; otherwise nothing changes.

- Each avatar gets a side badge in its top-left corner (the sheet's or the
  board's icon), styled like the muted and deafened tiles. The tooltip says
  it too: "Alice, on the board (idle)".
- Clicking an avatar opens a popover, which closes once something is
  picked:
  - On another caller's avatar: Mute for me (or Unmute for me) and Mute for
    everyone, in place of the "Manage audio" dialog, so it stays two
    clicks.
  - With a board: "Go to the board" or "Go to the sheet", for wherever
    they are, disabled when you're already there. On the board it also
    follows them (hunt-board's follow mode, through a `follow` message to
    the iframe, like `focus`).
  - Audio first, then location, when both apply.
- With no board and no call (or on your own avatar), a click does nothing,
  as now.
- The switch shows a count for the side you're not on ("Board · 2").

## Comments

- A comment on a puzzle's board lands in that puzzle's chat. It notifies
  nobody beyond what any chat message does (mentions, dingwords):
  `boardCommentAudience` stays for comments on the hunt board's cards.
- The puzzle page gets the board-focus wiring the board page has, waiting
  for the board to load (or wake) before focusing.
- Check comments read sensibly in Discord, where "the board" means less.

## Storage

A puzzle board's history is capped at 32 MiB (the hunt board keeps
256 MiB). Synthetic estimates, versions gzipped, images aside:

| Puzzle board                   | One version | History over a few hours of work       |
| ------------------------------ | ----------- | -------------------------------------- |
| Light: 20 strokes, 8 notes     | ~10 KiB     | well under 1 MiB                       |
| Busy: 100 strokes, 25 notes    | ~71 KiB     | ~2 MiB                                 |
| Heavy: 300 strokes, 50 notes   | ~300 KiB    | ~7 MiB                                 |
| At the ink limit (200k points) | ~1.2 MiB    | ~70 MiB over a 48-hour hunt, so capped |

## hunt-board

In hunt-board#6:

- Hide what only means something on the hunt board when the board is a
  puzzle's: the "Not on the board" panel, puzzle search, round frames and
  progress.
- Take a `follow` message from the page.
- The per-board version cap, by scope.
- A browser test that opens a puzzle's board.

## Not done

- No marker in the puzzle list for a puzzle with a board.
- "Follow on the board" when you're both on it: the button is disabled
  instead, as for the sheet.
- Comments on a puzzle's board haven't been checked in Discord.
