import type { ComponentProps } from "react";
import { useDeferredValue } from "react";
import { useTranslation } from "react-i18next";
import { useHuntPuzzleListShowSolved } from "../../../hooks/persisted-state";
import useSearchString from "../../../hooks/useSearchString";
import PuzzleSection from "../../PuzzleSection";
import { useForkPuzzleList } from "./context";
import { ListHeading } from "./styles";

// What follows the bookmarks: the search results, or every puzzle, or the
// unsolved ones
const BookmarksFollowedBy = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const [searchString] = useSearchString();
  const deferredSearchString = useDeferredValue(searchString);
  const [showSolved] = useHuntPuzzleListShowSolved(huntId);

  let listTitle;
  if (deferredSearchString.trim() !== "") {
    listTitle = t("puzzleList.searchResults", "Search results");
  } else if (showSolved) {
    listTitle = t("puzzleList.allPuzzles", "All puzzles");
  } else {
    listTitle = t("puzzleList.unsolvedPuzzles", "Unsolved puzzles");
  }
  return <ListHeading>{listTitle}</ListHeading>;
};

// Upstream's PuzzleSection as the list page renders its top-level sections,
// with a heading after the bookmarks so the rest of the list doesn't read as
// more of them.
const ForkPuzzleSection = (props: ComponentProps<typeof PuzzleSection>) => {
  const huntId = useForkPuzzleList()?.huntId;
  return (
    <>
      <PuzzleSection {...props} />
      {props.section.kind === "bookmarked" && huntId !== undefined && (
        <BookmarksFollowedBy huntId={huntId} />
      )}
    </>
  );
};

export default ForkPuzzleSection;
