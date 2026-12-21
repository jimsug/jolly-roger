import type { HuntType } from "../../../lib/models/Hunts";
import puzzlesForPuzzleList from "../../../lib/publications/puzzlesForPuzzleList";
import tagSynonymsForHuntApp from "../../../lib/publications/tagSynonymsForHuntApp";
import userStatusForHuntApp from "../../../lib/publications/userStatusForHuntApp";
import useDocumentVisible from "../useDocumentVisible";
import useTypedSubscribe from "../useTypedSubscribe";

// The fork's hunt-wide subscriptions, held by HuntApp while the user is in
// the hunt. Returns whether the hunt's puzzles are still loading, for
// HuntPuzzlesLoadingContext.
export default function useForkHuntSubscriptions(
  huntId: string,
  member: boolean,
  hunt: Pick<HuntType, "deleted"> | undefined,
): boolean {
  // Presence in the hunt: online while the tab is visible, away while it's
  // hidden, offline once we leave. This subscription is the only thing that
  // records it. It's made again with the new status when the tab is shown or
  // hidden, and stopping it (leaving the hunt, closing the tab, losing the
  // connection) marks this connection offline.
  const visible = useDocumentVisible();
  useTypedSubscribe(member ? userStatusForHuntApp : undefined, {
    hunt: huntId,
    status: visible ? "online" : "away",
  });

  // The server-wide tag synonym table, which tag chips, sorting and search
  // read tags through (see useTagSynonyms). Until it arrives they use the
  // built-in one.
  useTypedSubscribe(tagSynonymsForHuntApp);

  // The hunt's puzzles and tags (and the user's bookmarks), for the puzzle
  // list and every puzzle page. Held here so they stay up while the user
  // moves between puzzles, instead of each puzzle page publishing the whole
  // hunt again. Only for members of a hunt that isn't deleted, the people the
  // hunt's pages are shown to.
  const huntPuzzlesLoading = useTypedSubscribe(
    member && hunt && !hunt.deleted ? puzzlesForPuzzleList : undefined,
    { huntId, includeDeleted: false },
  );
  return huntPuzzlesLoading();
}
