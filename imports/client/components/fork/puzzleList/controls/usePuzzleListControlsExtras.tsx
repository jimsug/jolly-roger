import type { RefObject } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormControlProps } from "react-bootstrap/FormControl";
import Overlay from "react-bootstrap/Overlay";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import PressEnterHint from "../../../PressEnterHint";
import { useForkPuzzleList, useSingleMatch } from "../context";

// The fork's side of upstream's PuzzleListControls: sizes the grid for the
// fork's toggles, and makes the filter box open a lone match on Enter (with a
// hint saying so), take focus when a tag chip changes the search, and mention
// viewers while they're shown.
export default function usePuzzleListControlsExtras({
  searchString,
  searchBarRef,
}: {
  searchString: string;
  searchBarRef: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const state = useForkPuzzleList();
  const huntId = state?.huntId;
  const singleMatch = useSingleMatch();

  // Clicking a tag chip changes the search string, so put the cursor in the
  // filter box ready to refine it. Skipped on mount so loading the page
  // doesn't steal focus.
  const lastSearchString = useRef(searchString);
  useEffect(() => {
    if (searchString === lastSearchString.current) {
      return;
    }
    lastSearchString.current = searchString;
    const input = searchBarRef.current;
    if (input && document.activeElement !== input) {
      input.focus();
    }
  }, [searchString, searchBarRef]);

  const [searchFocused, setSearchFocused] = useState(false);
  const navigate = useNavigate();
  const onKeyDown: NonNullable<FormControlProps["onKeyDown"]> = (e) => {
    if (e.key === "Enter" && singleMatch && huntId) {
      e.preventDefault();
      void navigate(`/hunts/${huntId}/puzzles/${singleMatch._id}`);
    }
  };
  const onFocus = useCallback(() => {
    setSearchFocused(true);
  }, []);
  const onBlur = useCallback(() => {
    setSearchFocused(false);
  }, []);

  const searchInputProps = {
    onKeyDown,
    onFocus,
    onBlur,
    // In place of upstream's placeholder while viewers are shown
    ...(state?.viewersShown
      ? {
          placeholder: t(
            "puzzleList.filterByPlaceholderWithViewers",
            "Filter by title, answer, tag, or viewer",
          ),
        }
      : {}),
  };

  const searchHint = (
    <Overlay
      target={searchBarRef.current}
      show={searchFocused && singleMatch !== undefined}
      placement="bottom-start"
    >
      <Tooltip id={`${idPrefix}-single-match-tooltip`}>
        <PressEnterHint title={singleMatch?.title ?? ""} />
      </Tooltip>
    </Overlay>
  );

  return {
    // For the grid and the search box's cell
    gridProps: {
      $forkToggles: state ? (state.allowUnlockablePuzzles ? 2 : 1) : 0,
    },
    searchInputProps,
    searchHint,
  };
}
