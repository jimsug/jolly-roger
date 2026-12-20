import { faClock } from "@fortawesome/free-regular-svg-icons/faClock";
import { faEye } from "@fortawesome/free-regular-svg-icons/faEye";
import { faEyeSlash } from "@fortawesome/free-regular-svg-icons/faEyeSlash";
import { faFolderOpen } from "@fortawesome/free-regular-svg-icons/faFolderOpen";
import { faEraser } from "@fortawesome/free-solid-svg-icons/faEraser";
import { faPencilAlt } from "@fortawesome/free-solid-svg-icons/faPencilAlt";
import { faPlus } from "@fortawesome/free-solid-svg-icons/faPlus";
import { faStar } from "@fortawesome/free-solid-svg-icons/faStar";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  type ComponentPropsWithRef,
  type FC,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import Button from "react-bootstrap/Button";
import ButtonToolbar from "react-bootstrap/ButtonToolbar";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import InputGroup from "react-bootstrap/InputGroup";
import Overlay from "react-bootstrap/Overlay";
import ToggleButton from "react-bootstrap/ToggleButton";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import styled, { css } from "styled-components";
import type { PuzzleType } from "../../lib/models/Puzzles";
import type { TagType } from "../../lib/models/Tags";
import createPuzzle from "../../methods/createPuzzle";
import type {
  LockedDisplayMode,
  PuzzleListState,
} from "../hooks/persisted-state";
import useFocusRefOnFindHotkey from "../hooks/useFocusRefOnFindHotkey";
import PressEnterHint from "./PressEnterHint";
import type {
  PuzzleModalFormHandle,
  PuzzleModalFormSubmitPayload,
} from "./PuzzleModalForm";
import PuzzleModalForm from "./PuzzleModalForm";
import ResponsiveToggleButtonGroup from "./styling/ResponsiveToggleButtonGroup";
import { mediaBreakpointDown } from "./styling/responsive";

const ViewControls = styled.div<{ $canUpdate?: boolean; $toggles: number }>`
  display: grid;
  grid-template-columns: ${(props) => "auto ".repeat(props.$toggles)}1fr;
  align-items: end;
  gap: 1em;
  margin-bottom: 1em;
  ${(props) =>
    props.$canUpdate &&
    mediaBreakpointDown(
      "xs",
      css`
        grid-template-columns: 1fr 1fr;
      `,
    )}

  @media (width < 360px) {
    /* For very narrow viewports (like iPad Split View) */
    grid-template-columns: 100%;
  }

  .btn {
    /* Inputs and Button Toolbars are not quite the same height */
    padding-top: 7px;
    padding-bottom: 7px;
  }
`;

const SearchFormGroup = styled(FormGroup)<{ $column: number }>`
  grid-column: ${(props) => props.$column} / -1;
  ${mediaBreakpointDown(
    "sm",
    css`
      grid-column: 1 / -1;
    `,
  )}
`;

const SearchFormLabel = styled(FormLabel)<{ $canUpdate?: boolean }>`
  display: ${(props) => (props.$canUpdate ? "none" : "inline-block")};
  ${mediaBreakpointDown(
    "sm",
    css`
      display: none;
    `,
  )}
`;

const OperatorActionsFormGroup = styled(FormGroup)`
  ${mediaBreakpointDown(
    "xs",
    css`
      order: -1;
    `,
  )}
`;

const AddPuzzleFormGroup = styled(FormGroup)`
  justify-self: end;
  ${mediaBreakpointDown(
    "xs",
    css`
      justify-self: auto;
      order: -1;
    `,
  )}

  @media (width < 360px) {
    order: -2;
  }
`;

const StyledButton: FC<ComponentPropsWithRef<typeof Button>> = styled(Button)`
  @media (width < 360px) {
    width: 100%;
  }
`;

const PuzzleListControls = ({
  huntId,
  tags,
  canUpdate,
  addModalRef,
  canDestroy,
  displayMode,
  onDisplayModeChange,
  showSolved,
  onShowSolvedChange,
  allowUnlockablePuzzles,
  lockedDisplayMode,
  onLockedDisplayModeChange,
  viewersShown,
  onViewersShownChange,
  operatorActionsHidden,
  onOperatorActionsHiddenChange,
  searchString,
  onSearchStringChange,
  singleMatch,
}: {
  huntId: string;
  tags: TagType[];
  canUpdate: boolean;
  // The page opens the add form too, from a group or for the bookmarklet
  addModalRef: RefObject<PuzzleModalFormHandle | null>;
  canDestroy: boolean;
  displayMode: PuzzleListState["displayMode"];
  onDisplayModeChange: (mode: PuzzleListState["displayMode"]) => void;
  showSolved: boolean;
  onShowSolvedChange: (show: boolean) => void;
  // The locked filter only shows in hunts that allow locked puzzles
  allowUnlockablePuzzles: boolean;
  lockedDisplayMode: LockedDisplayMode;
  onLockedDisplayModeChange: (mode: LockedDisplayMode) => void;
  viewersShown: boolean;
  onViewersShownChange: (shown: boolean) => void;
  operatorActionsHidden: boolean;
  onOperatorActionsHiddenChange: (hidden: boolean) => void;
  searchString: string;
  onSearchStringChange: (value: string) => void;
  // With the filter narrowed down to one puzzle, Enter opens it
  singleMatch: PuzzleType | undefined;
}) => {
  const searchBarRef = useRef<HTMLInputElement>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  useFocusRefOnFindHotkey(searchBarRef);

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
  }, [searchString]);

  const setOperatorActionsHiddenString = useCallback(
    (value: string) => {
      onOperatorActionsHiddenChange(value === "hide");
    },
    [onOperatorActionsHiddenChange],
  );

  const onAdd = useCallback(
    (
      state: PuzzleModalFormSubmitPayload,
      callback: (error?: Error) => void,
    ) => {
      const { docType, ...rest } = state;
      if (!docType) {
        callback(new Error("No docType provided"));
        return;
      }

      function onAddComplete(error?: Error) {
        if (!error && addModalRef.current) {
          addModalRef.current.reset();
        }
        callback(error);
      }

      createPuzzle.call({ docType, ...rest }, onAddComplete);
    },
    [addModalRef],
  );

  const onSearchInputChange: NonNullable<FormControlProps["onChange"]> =
    useCallback(
      (e) => {
        onSearchStringChange(e.currentTarget.value);
      },
      [onSearchStringChange],
    );

  const clearSearch = useCallback(() => {
    onSearchStringChange("");
  }, [onSearchStringChange]);

  const setShowSolvedString = useCallback(
    (value: string) => {
      onShowSolvedChange(value === "show");
    },
    [onShowSolvedChange],
  );

  const setViewersShownString = useCallback(
    (value: string) => {
      onViewersShownChange(value === "show");
    },
    [onViewersShownChange],
  );

  const showAddModal = useCallback(() => {
    if (addModalRef.current) {
      addModalRef.current.show();
    }
  }, [addModalRef]);

  const navigate = useNavigate();
  const onSearchKeyDown: NonNullable<FormControlProps["onKeyDown"]> = (e) => {
    if (e.key === "Enter" && singleMatch) {
      e.preventDefault();
      void navigate(`/hunts/${huntId}/puzzles/${singleMatch._id}`);
    }
  };
  const onSearchFocus = useCallback(() => {
    setSearchFocused(true);
  }, []);
  const onSearchBlur = useCallback(() => {
    setSearchFocused(false);
  }, []);

  const { t } = useTranslation();

  const idPrefix = useId();

  const canManagePuzzles = canUpdate || canDestroy;
  const addPuzzleContent = canManagePuzzles && (
    <>
      <PuzzleModalForm
        huntId={huntId}
        tags={tags}
        ref={addModalRef}
        onSubmit={onAdd}
      />
      <OperatorActionsFormGroup>
        <FormLabel>{t("puzzleList.viewMode.label", "View")}</FormLabel>
        <ButtonToolbar>
          <ResponsiveToggleButtonGroup
            type="radio"
            name="operator-actions"
            defaultValue="show"
            value={operatorActionsHidden ? "hide" : "show"}
            onChange={setOperatorActionsHiddenString}
          >
            <ToggleButton
              id={`${idPrefix}-operator-actions-hide-button`}
              variant="outline-info"
              value="hide"
            >
              <FontAwesomeIcon icon={faPencilAlt} />{" "}
              {t("puzzleList.viewMode.solver", "Solver")}
            </ToggleButton>
            <ToggleButton
              id={`${idPrefix}-operator-actions-show-button`}
              variant="outline-info"
              value="show"
            >
              <FontAwesomeIcon icon={faStar} />{" "}
              {t("puzzleList.viewMode.deputy", "Deputy")}
            </ToggleButton>
          </ResponsiveToggleButtonGroup>
        </ButtonToolbar>
      </OperatorActionsFormGroup>
      {!operatorActionsHidden && canUpdate ? (
        <AddPuzzleFormGroup>
          <StyledButton variant="primary" onClick={showAddModal}>
            <FontAwesomeIcon icon={faPlus} />{" "}
            {t("puzzle.edit.addPuzzle", "Add a puzzle")}
          </StyledButton>
        </AddPuzzleFormGroup>
      ) : undefined}
    </>
  );

  // Toggle groups before the operator controls and the search box
  const toggleCount = allowUnlockablePuzzles ? 4 : 3;

  return (
    <ViewControls $canUpdate={canManagePuzzles} $toggles={toggleCount + 1}>
      <FormGroup>
        <FormLabel>{t("puzzleList.organizeBy", "Organize by")}</FormLabel>
        <ButtonToolbar>
          <ResponsiveToggleButtonGroup
            type="radio"
            name="puzzle-view"
            defaultValue="group"
            value={displayMode}
            onChange={onDisplayModeChange}
          >
            <ToggleButton
              id={`${idPrefix}-view-group-button`}
              variant="outline-info"
              value="group"
            >
              <FontAwesomeIcon icon={faFolderOpen} />{" "}
              {t("puzzleList.byGroup", "Group")}
            </ToggleButton>
            <ToggleButton
              id={`${idPrefix}-view-unlock-button`}
              variant="outline-info"
              value="unlock"
            >
              <FontAwesomeIcon icon={faClock} />{" "}
              {t("puzzleList.byUnlock", "When added")}
            </ToggleButton>
          </ResponsiveToggleButtonGroup>
        </ButtonToolbar>
      </FormGroup>
      <FormGroup>
        <FormLabel>
          {t("puzzleList.solvedPuzzles.label", "Solved puzzles")}
        </FormLabel>
        <ButtonToolbar>
          <ResponsiveToggleButtonGroup
            type="radio"
            name="show-solved"
            defaultValue="show"
            value={showSolved ? "show" : "hide"}
            onChange={setShowSolvedString}
          >
            <ToggleButton
              id={`${idPrefix}-solved-hide-button`}
              variant="outline-info"
              value="hide"
            >
              {t("puzzleList.solvedPuzzles.hide", "Hide")}
            </ToggleButton>
            <ToggleButton
              id={`${idPrefix}-solved-show-button`}
              variant="outline-info"
              value="show"
            >
              {t("puzzleList.solvedPuzzles.show", "Show")}
            </ToggleButton>
          </ResponsiveToggleButtonGroup>
        </ButtonToolbar>
      </FormGroup>
      {allowUnlockablePuzzles && (
        <FormGroup>
          <FormLabel>
            {t("puzzleList.lockedPuzzles", "Locked puzzles")}
          </FormLabel>
          <ButtonToolbar>
            <ResponsiveToggleButtonGroup
              type="radio"
              name="show-locked"
              defaultValue="all"
              value={lockedDisplayMode}
              onChange={onLockedDisplayModeChange}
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
            value={viewersShown ? "show" : "hide"}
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
      {addPuzzleContent}
      <SearchFormGroup
        $column={canManagePuzzles ? 1 : toggleCount + 1}
        controlId={`${idPrefix}-puzzle-search`}
      >
        <SearchFormLabel $canUpdate={canManagePuzzles}>
          {t("common.search", "Search")}
        </SearchFormLabel>
        <InputGroup>
          <FormControl
            as="input"
            type="text"
            ref={searchBarRef}
            placeholder={
              viewersShown
                ? t(
                    "puzzleList.filterByPlaceholderWithViewers",
                    "Filter by title, answer, tag, or viewer",
                  )
                : t(
                    "puzzleList.filterByPlaceholder",
                    "Filter by title, answer, or tag",
                  )
            }
            value={searchString}
            onChange={onSearchInputChange}
            onKeyDown={onSearchKeyDown}
            onFocus={onSearchFocus}
            onBlur={onSearchBlur}
          />
          <Button variant="secondary" onClick={clearSearch}>
            <FontAwesomeIcon icon={faEraser} />
          </Button>
        </InputGroup>
        <Overlay
          target={searchBarRef.current}
          show={searchFocused && singleMatch !== undefined}
          placement="bottom-start"
        >
          <Tooltip id={`${idPrefix}-single-match-tooltip`}>
            <PressEnterHint title={singleMatch?.title ?? ""} />
          </Tooltip>
        </Overlay>
      </SearchFormGroup>
    </ViewControls>
  );
};

export default PuzzleListControls;
