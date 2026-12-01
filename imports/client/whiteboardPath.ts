import Documents from "../lib/models/Documents";

// Where a hunt's whiteboard puzzle is shown: the board page when it's a
// service board's chat, else the in-repo whiteboard. The board documents come
// with HuntNav's subscription, which every hunt page has. Reads reactively
// inside a tracker.
export default function whiteboardPath(
  huntId: string,
  puzzleId: string | undefined,
): string {
  const service =
    puzzleId !== undefined &&
    !!Documents.findOne(
      { hunt: huntId, provider: "board", "value.chatPuzzle": puzzleId },
      { projection: { _id: 1 } },
    );
  return service ? `/hunts/${huntId}/board` : `/hunts/${huntId}/whiteboard`;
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
