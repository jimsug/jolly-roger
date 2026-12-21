import { faEye } from "@fortawesome/free-regular-svg-icons/faEye";
import { faEyeSlash } from "@fortawesome/free-regular-svg-icons/faEyeSlash";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useCallback, useId } from "react";
import ButtonToolbar from "react-bootstrap/ButtonToolbar";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import ToggleButton from "react-bootstrap/ToggleButton";
import { useTranslation } from "react-i18next";
import ResponsiveToggleButtonGroup from "../../../styling/ResponsiveToggleButtonGroup";
import { useForkPuzzleList } from "../context";

// The fork's toggles, after upstream's in the list controls: the locked
// filter (in hunts that allow locked puzzles) and the viewers column. Each
// is its own cell in the controls' grid (see forkViewControlsCss).
const PuzzleListToggles = () => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const state = useForkPuzzleList();
  const setViewersShown = state?.setViewersShown;
  const setViewersShownString = useCallback(
    (value: string) => {
      setViewersShown?.(value === "show");
    },
    [setViewersShown],
  );

  if (!state) {
    return null;
  }

  return (
    <>
      {state.allowUnlockablePuzzles && (
        <FormGroup>
          <FormLabel>
            {t("puzzleList.lockedPuzzles", "Locked puzzles")}
          </FormLabel>
          <ButtonToolbar>
            <ResponsiveToggleButtonGroup
              type="radio"
              name="show-locked"
              defaultValue="all"
              value={state.lockedDisplayMode}
              onChange={state.setLockedDisplayMode}
            >
              <ToggleButton
                id={`${idPrefix}-locked-hide-button`}
                variant="outline-info"
                value="unlocked"
              >
                {t("puzzleList.lockedFilter.unlocked", "Unlocked")}
              </ToggleButton>
              <ToggleButton
                id={`${idPrefix}-locked-only-button`}
                variant="outline-info"
                value="locked"
              >
                {t("puzzleList.lockedFilter.locked", "Locked")}
              </ToggleButton>
              <ToggleButton
                id={`${idPrefix}-locked-all-button`}
                variant="outline-info"
                value="all"
              >
                {t("puzzleList.lockedFilter.all", "All")}
              </ToggleButton>
            </ResponsiveToggleButtonGroup>
          </ButtonToolbar>
        </FormGroup>
      )}
      <FormGroup>
        <FormLabel>{t("puzzleList.viewers.label", "Viewers")}</FormLabel>
        <ButtonToolbar>
          <ResponsiveToggleButtonGroup
            type="radio"
            name="show-viewers"
            defaultValue="show"
            value={state.viewersShown ? "show" : "hide"}
            onChange={setViewersShownString}
          >
            <ToggleButton
              id={`${idPrefix}-viewers-hide-button`}
              variant="outline-info"
              value="hide"
            >
              <FontAwesomeIcon icon={faEyeSlash} />{" "}
              {t("puzzleList.viewers.hide", "Hide")}
            </ToggleButton>
            <ToggleButton
              id={`${idPrefix}-viewers-show-button`}
              variant="outline-info"
              value="show"
            >
              <FontAwesomeIcon icon={faEye} />{" "}
              {t("puzzleList.viewers.show", "Show")}
            </ToggleButton>
          </ResponsiveToggleButtonGroup>
        </ButtonToolbar>
      </FormGroup>
    </>
  );
};

export default PuzzleListToggles;
