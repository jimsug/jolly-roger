import Flags from "../../Flags";
import Logger from "../../Logger";
import PuzzleInterests from "../../lib/models/PuzzleInterests";
import PuzzleNotifications from "../../lib/models/PuzzleNotifications";
import UserStatuses from "../../lib/models/UserStatuses";
import { purgeBoards } from "../board";
import { purgeDocumentCache } from "../documentCache";
import CachedDocuments from "../models/CachedDocuments";

// The fork's part of purging a hunt (../jobs/purgeHunt). Its collections are
// listed as left untouched by upstream's sweep because runForkPurgeSteps
// removes their rows itself. The document cache's rows in particular have to
// go after their Drive files, and last, so that a refill can't slip in
// between and leave files behind.
export const FORK_COLLECTIONS_PURGED_SEPARATELY = [
  PuzzleNotifications,
  PuzzleInterests,
  UserStatuses,
  CachedDocuments,
];

// How many progress items runForkPurgeSteps reports
export const FORK_PURGE_STEPS = 3;

type Report = (
  stepDone: boolean,
  current?: { completed: number; total: number },
) => Promise<void>;

export async function runForkPurgeSteps(
  huntId: string,
  signal: AbortSignal,
  report: Report,
) {
  for (const model of [PuzzleNotifications, PuzzleInterests, UserStatuses]) {
    signal.throwIfAborted();
    await model.removeAsync({ hunt: huntId });
  }
  await report(true);

  // Delete the hunt's boards from the board service
  await purgeBoards(huntId);
  await report(true);

  // Delete the hunt's cached documents from Google Drive, then their rows
  if (await Flags.activeAsync("disable.google")) {
    Logger.info(
      "Skipping cached document deletion because Google is disabled by feature flag",
      { huntId },
    );
    await CachedDocuments.removeAsync({ hunt: huntId });
  } else {
    await purgeDocumentCache(huntId, {
      signal,
      onProgress: (completed, total) => report(false, { completed, total }),
    });
  }
  await report(true);
}
