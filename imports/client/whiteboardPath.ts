import Documents from "../lib/models/Documents";

// Where a hunt's whiteboard puzzle is shown: the board page, whose chat it
// is
export default function whiteboardPath(huntId: string): string {
  return `/hunts/${huntId}/board`;
}

// Whether the hunt has a board on the board service
export function huntHasServiceBoard(huntId: string): boolean {
  return !!Documents.findOne(
    { hunt: huntId, provider: "board", puzzle: { $exists: false } },
    { projection: { _id: 1 } },
  );
}

// Whether a puzzle's chat holds a service board's comments
export function isServiceBoardChat(huntId: string, puzzleId: string): boolean {
  return !!Documents.findOne(
    {
      hunt: huntId,
      provider: "board",
      $or: [{ puzzle: puzzleId }, { "value.chatPuzzle": puzzleId }],
    },
    { projection: { _id: 1 } },
  );
}
