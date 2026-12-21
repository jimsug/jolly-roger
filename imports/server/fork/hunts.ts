import { parseInitialTags } from "../../lib/defaultHuntTags";
import Settings from "../../lib/models/Settings";
import { addServiceAccountToHunts } from "../boardServiceAccount";
import { replenishDocumentCache } from "../documentCache";

// The fork's part of creating a hunt (../methods/createHunt)

// The tags a new hunt starts with: the creator's own list if they gave one
// (empty means none), else the admin-configured list on the Setup page, else
// upstream's built-in list
export async function initialTagNames(
  initialTags: string[] | undefined,
  builtIn: string[],
): Promise<string[]> {
  if (initialTags) {
    return initialTags;
  }
  const setting = await Settings.findOneAsync({ name: "server.settings" });
  const configured = setting?.value.defaultHuntTags;
  return configured === undefined ? builtIn : parseInitialTags(configured);
}

// Run once the hunt exists. The board service's account is in every hunt, so
// its feed of the hunt's puzzles works from the hunt's first board.
export async function setUpForkHunt(huntId: string) {
  const boardService = await Settings.findOneAsync({ name: "board.service" });
  if (boardService) {
    await addServiceAccountToHunts(boardService.value.serviceUserId, [huntId]);
  }
}

// Run after the hunt's Drive folder exists. The document cache's sweep skips
// hunts without puzzles, so a new hunt's cache is filled here, ready for its
// first puzzle.
export async function finishSettingUpForkHunt(huntId: string) {
  await replenishDocumentCache(huntId);
}
