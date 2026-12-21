import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import isAdmin from "../../../../lib/isAdmin";
import puzzleInterestsForHunt from "../../../../lib/publications/puzzleInterestsForHunt";
import puzzlesForPuzzleList from "../../../../lib/publications/puzzlesForPuzzleList";
import { useBreadcrumb } from "../../../hooks/breadcrumb";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";
import HuntPuzzlesLoadingContext from "../../HuntPuzzlesLoadingContext";

// The fork's side of upstream's PuzzleListPage. The hunt's puzzles and tags
// come from HuntApp's subscription, so the page subscribes again only for
// admins, who also see deleted puzzles (which that leaves out, and which the
// publication only sends admins).
export function usePuzzleListPageExtras(huntId: string) {
  const { t } = useTranslation();
  useBreadcrumb({
    title: t("puzzleList.breadcrumbTitle", "Puzzles"),
    path: `/hunts/${huntId}/puzzles`,
  });

  const admin = useTracker(() => isAdmin(Meteor.user()), []);
  const huntPuzzlesLoading = useContext(HuntPuzzlesLoadingContext);

  // Don't bother including this in loading - it's ok if they trickle in
  useTypedSubscribe(puzzleInterestsForHunt, { huntId });

  return {
    listPublication: admin ? puzzlesForPuzzleList : undefined,
    huntPuzzlesLoading,
  };
}
