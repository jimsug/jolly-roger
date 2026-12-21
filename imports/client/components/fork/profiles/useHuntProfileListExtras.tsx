import { useTracker } from "meteor/react-meteor-data";
import { useMemo } from "react";
import styled from "styled-components";
import Puzzles from "../../../../lib/models/Puzzles";
import UserStatuses from "../../../../lib/models/UserStatuses";
import puzzlesForHuntProfileList from "../../../../lib/publications/puzzlesForHuntProfileList";
import userStatusesForHunt from "../../../../lib/publications/userStatusesForHunt";
import summarizeUserStatuses from "../../../../lib/summarizeUserStatuses";
import useDocumentVisible from "../../../hooks/useDocumentVisible";
import useNow from "../../../hooks/useNow";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";
import UserStatusBadge from "../../UserStatusBadge";
import type { ProfileListExtras } from "./ProfileListExtras";

const StatusBlock = styled.div`
  margin-left: 0.5rem;
`;

// A hunt's list of hunters with each one's presence: what they're on and
// when they were last active. The page waits on loading as it does on its
// own subscriptions.
const useHuntProfileListExtras = (huntId: string) => {
  const statusesLoading = useTypedSubscribe(userStatusesForHunt, { huntId });
  // Puzzle titles for the "last active on" links
  const puzzlesLoading = useTypedSubscribe(puzzlesForHuntProfileList, {
    huntId,
  });
  const presenceLoading = statusesLoading() || puzzlesLoading();

  const userStatuses = useTracker(
    () =>
      presenceLoading
        ? {}
        : summarizeUserStatuses(UserStatuses.find({ hunt: huntId }).fetch()),
    [huntId, presenceLoading],
  );
  const puzzleTitles = useTracker(() => {
    const titles = new Map<string, string>();
    Puzzles.find({ hunt: huntId }, { projection: { title: 1 } }).forEach(
      (puzzle) => {
        titles.set(puzzle._id, puzzle.title);
      },
    );
    return titles;
  }, [huntId]);
  // Someone on the whiteboard's chat or call links to the board itself
  const whiteboardPuzzle = useTracker(
    () =>
      Puzzles.findOne(
        { hunt: huntId, kind: "whiteboard" },
        { projection: { _id: 1 } },
      )?._id,
    [huntId],
  );
  // One clock for every badge, so the list re-renders once a minute rather
  // than one badge at a time. It stops while the tab is hidden.
  const visible = useDocumentVisible();
  const now = useNow(visible ? 60 * 1000 : null);

  const profileList: ProfileListExtras = useMemo(
    () => ({
      renderUserExtras: (user) => (
        <StatusBlock>
          <UserStatusBadge
            summary={userStatuses[user._id]}
            huntId={huntId}
            puzzleTitles={puzzleTitles}
            whiteboardPuzzle={whiteboardPuzzle}
            now={now}
          />
        </StatusBlock>
      ),
    }),
    [huntId, userStatuses, puzzleTitles, whiteboardPuzzle, now],
  );

  return { loading: presenceLoading, profileList };
};

export default useHuntProfileListExtras;
