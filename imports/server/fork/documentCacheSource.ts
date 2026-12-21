import { GaxiosError } from "gaxios";
import Flags from "../../Flags";
import Logger from "../../Logger";
import type { GdriveMimeTypesType } from "../../lib/GdriveMimeTypes";
import { puzzleDocumentName, renameDocument } from "../gdrive";
import CachedDocuments from "../models/CachedDocuments";
import { registerDocumentSource } from "./gdriveSeams";

// Takes the oldest available cached document of the requested type out of the
// hunt's document cache. Deleting the row is atomic, so two puzzles can't
// claim the same file, and from then on the file belongs to the puzzle.
async function claimCachedDocument(huntId: string, type: GdriveMimeTypesType) {
  const claimed = await CachedDocuments.collection
    .rawCollection()
    .findOneAndDelete(
      { hunt: huntId, "value.type": type, status: "available" },
      { sort: { createdAt: 1 } },
    );
  return claimed ?? undefined;
}

// Renames a freshly claimed cached document for its puzzle. The rename
// doubles as a check that the file still exists (files.update rejects with a
// 404 for a missing file): a cached document deleted in Drive behind the
// cache's back (despite its name) must not be attached to the puzzle, since
// nothing would repair that later. Other failures leave the file attached
// under its cached name, which the next rename puts right.
async function renameClaimedDocument(
  fileId: string,
  name: string,
  puzzleId: string,
) {
  Logger.info("Claiming cached document for puzzle", {
    puzzle: puzzleId,
    fileId,
  });
  try {
    await renameDocument(fileId, name);
    return true;
  } catch (error) {
    if (error instanceof GaxiosError && error.status === 404) {
      Logger.error("Cached document no longer exists in Drive; skipping it", {
        puzzle: puzzleId,
        fileId,
        error,
      });
      return false;
    }
    Logger.warn("Failed to rename cached document", {
      puzzle: puzzleId,
      fileId,
      error,
    });
    return true;
  }
}

// A cached document from the hunt's document cache saves the Drive round
// trips (and the wait) that creating a file costs. With the cache switched
// off, or nothing cached, ensureDocument creates the file on the spot.
registerDocumentSource(async (puzzle, type) => {
  if (await Flags.activeAsync("disable.gdrive_document_cache")) {
    return undefined;
  }
  const cached = await claimCachedDocument(puzzle.hunt, type);
  if (
    !cached ||
    !(await renameClaimedDocument(
      cached.value.id,
      await puzzleDocumentName(puzzle.title),
      puzzle._id,
    ))
  ) {
    return undefined;
  }
  return {
    type: cached.value.type,
    id: cached.value.id,
    folder: cached.value.folder,
  };
});
