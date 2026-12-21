import Flags from "../../Flags";
import Logger from "../../Logger";
import Documents from "../../lib/models/Documents";
import { deleteDocument, ensureHuntFolderPermission } from "../gdrive";
import GoogleClient from "../googleClientRefresher";
import withLock from "../withLock";

// Whether Drive can be used, for callers that skip their Drive work rather
// than fail without it (gdrive.ts's checkClientOk, as a boolean)
export async function isGoogleAvailable() {
  return GoogleClient.ready() && !(await Flags.activeAsync("disable.google"));
}

// Grants under way, so opening several puzzles at once asks Drive only once
const pendingFolderPermissions = new Map<string, Promise<void>>();

// ensureHuntFolderPermission without the wait. Drive can take seconds to
// answer, and at kickoff every join and every new hunter's first puzzle would
// sit on it (#274). A failure is only logged: nothing is recorded until Drive
// says yes, so the user's next puzzle tries again.
export function queueHuntFolderPermission(
  huntId: string,
  userId: string,
  googleAccount: string,
): void {
  const key = `${huntId}/${userId}/${googleAccount}`;
  if (pendingFolderPermissions.has(key)) return;
  const grant = ensureHuntFolderPermission(huntId, userId, googleAccount)
    .catch((error: unknown) => {
      Logger.warn("Unable to grant hunt folder permission", {
        huntId,
        userId,
        error,
      });
    })
    .finally(() => {
      pendingFolderPermissions.delete(key);
    });
  pendingFolderPermissions.set(key, grant);
}

// Removes the document attached to a puzzle that never made it into the
// database, so a failed creation doesn't leave a stray file in Drive (see
// addPuzzle).
export async function deleteUnusedDocument(puzzle: { _id: string }) {
  await withLock(`puzzle:${puzzle._id}:documents`, async () => {
    const doc = await Documents.findOneAsync({
      puzzle: puzzle._id,
      provider: "google",
    });
    if (!doc) {
      return;
    }
    await deleteDocument(doc.value.id);
    await Documents.removeAsync(doc._id);
  });
}
