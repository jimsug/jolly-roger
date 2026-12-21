import type { GdriveMimeTypesType } from "../../lib/GdriveMimeTypes";
import type { DocumentType } from "../../lib/models/Documents";
import Documents from "../../lib/models/Documents";

// The fork's hooks into upstream's gdrive.ts. Kept apart from fork/gdrive.ts,
// which calls into gdrive.ts, so neither imports the other.

// Puzzle files are named "↔️ <title>" rather than upstream's "<title>: <team
// name>", so they're easy to pick out in Drive's recents list. Used on
// creation and on rename, in place of upstream's name (undefined would leave
// upstream's).
export function forkPuzzleDocumentName(
  puzzleTitle: string,
): string | undefined {
  return `↔️ ${puzzleTitle}`;
}

type GoogleDocumentValue = Extract<
  DocumentType,
  { provider: "google" }
>["value"];

// Somewhere a puzzle's Google document can come from other than a new file,
// such as the hunt's document cache (see documentCacheSource.ts). Returns the
// document to attach, or undefined to pass.
type DocumentSource = (
  puzzle: { _id: string; title: string; hunt: string },
  type: GdriveMimeTypesType,
) => Promise<GoogleDocumentValue | undefined>;

const documentSources: DocumentSource[] = [];

export function registerDocumentSource(source: DocumentSource) {
  documentSources.push(source);
}

// Called by ensureDocument under the puzzle's document lock, just before it
// looks for the puzzle's document and otherwise creates one: attaches a
// document from the first source that has one, so ensureDocument finds it.
export async function insertSourcedDocument(
  puzzle: { _id: string; title: string; hunt: string },
  type: GdriveMimeTypesType,
) {
  if (documentSources.length === 0) {
    return;
  }
  const google = { puzzle: puzzle._id, provider: "google" } as const;
  if (await Documents.findOneAsync(google)) {
    return;
  }
  for (const source of documentSources) {
    const value = await source(puzzle, type);
    if (value) {
      await Documents.insertAsync({ hunt: puzzle.hunt, ...google, value });
      return;
    }
  }
}
