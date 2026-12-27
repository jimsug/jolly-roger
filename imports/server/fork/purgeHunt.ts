import Flags from "../../Flags";
import Logger from "../../Logger";
import PuzzleInterests from "../../lib/models/PuzzleInterests";
import PuzzleNotifications from "../../lib/models/PuzzleNotifications";
import UserStatuses from "../../lib/models/UserStatuses";
import { purgeBoards } from "../board";
import { purgeDocumentCache } from "../documentCache";
import CachedDocuments from "../models/CachedDocuments";

// The fork's part of purging a hunt (../jobs/purgeHunt). Its collections are
// listed as left untouched by upstream's sweep because the steps below
// remove their rows themselves. The document cache's rows in particular have to
// go after their Drive files, and last, so that a refill can't slip in
// between and leave files behind.
export const FORK_COLLECTIONS_PURGED_SEPARATELY = [
  PuzzleNotifications,
  PuzzleInterests,
  UserStatuses,
  CachedDocuments,
];

// How many progress items the two steps below report between them
export const FORK_PURGE_STEPS = 3;

type Report = (
  stepDone: boolean,
  current?: { completed: number; total: number },
) => Promise<void>;

// Before upstream's sweep, which takes the hunt's documents (and so the
// boards' rows) with it
export async function runForkPurgeStepsBeforeSweep(
  huntId: string,
  signal: AbortSignal,
  report: Report,
) {
  // Delete the hunt's boards from the board service
  await purgeBoards(huntId);
  await report(true);

  // One at a time: upstream's typed selectors don't let a loop over the
  // models call removeAsync
  signal.throwIfAborted();
  await PuzzleNotifications.removeAsync({ hunt: huntId });
  signal.throwIfAborted();
  await PuzzleInterests.removeAsync({ hunt: huntId });
  signal.throwIfAborted();
  await UserStatuses.removeAsync({ hunt: huntId });
  await report(true);
}

// Last of all, so that a refill can't slip in between the cached files being
// deleted and their rows going
export async function runForkPurgeStepsAfterSweep(
  huntId: string,
  signal: AbortSignal,
  report: Report,
) {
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
