import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { faCopy } from "@fortawesome/free-solid-svg-icons/faCopy";
import { faEraser } from "@fortawesome/free-solid-svg-icons/faEraser";
import { faPuzzlePiece } from "@fortawesome/free-solid-svg-icons/faPuzzlePiece";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import React, {
  useCallback,
  useDeferredValue,
  useId,
  useMemo,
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
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import ToggleButton from "react-bootstrap/ToggleButton";
import ToggleButtonGroup from "react-bootstrap/ToggleButtonGroup";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import styled, { css } from "styled-components";
import type { GuessQueueFilterableState } from "../../lib/guessShownInQueue";
import guessShownInQueue, {
  GUESS_QUEUE_FILTERABLE_STATES,
} from "../../lib/guessShownInQueue";
import { indexedById } from "../../lib/listUtils";
import type { GuessType } from "../../lib/models/Guesses";
import Guesses from "../../lib/models/Guesses";
import type { HuntType } from "../../lib/models/Hunts";
import Hunts from "../../lib/models/Hunts";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles from "../../lib/models/Puzzles";
import { userHasPermissionForAction } from "../../lib/permission_stubs";
import guessesForGuessQueue from "../../lib/publications/guessesForGuessQueue";
import setGuessState from "../../methods/setGuessState";
import { guessURL } from "../../model-helpers";
import { useBreadcrumb } from "../hooks/breadcrumb";
import { useGuessQueueNotificationsForHunt } from "../hooks/persisted-state";
import useFocusRefOnFindHotkey from "../hooks/useFocusRefOnFindHotkey";
import useObservedFind from "../hooks/useObservedFind";
import useSearchString from "../hooks/useSearchString";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import indexedDisplayNames from "../indexedDisplayNames";
import { compileGuessMatcher } from "../search";
import CalendarTime from "./CalendarTime";
import CopyToClipboardButton from "./CopyToClipboardButton";
import GuessState from "./GuessState";
import {
  formatGuessDirection,
  GuessConfidenceBadge,
  GuessDirectionBadge,
} from "./guessDetails";
import Markdown from "./Markdown";
import PuzzleAnswer from "./PuzzleAnswer";
import Breakable from "./styling/Breakable";
import ResponsiveToggleButtonGroup from "./styling/ResponsiveToggleButtonGroup";
import type { Breakpoint } from "./styling/responsive";
import { mediaBreakpointDown } from "./styling/responsive";

const compactViewBreakpoint: Breakpoint = "md";

// How the state filter shows each state. The buttons follow
// GUESS_QUEUE_FILTERABLE_STATES' order.
const STATE_FILTER_BUTTONS: Record<
  GuessQueueFilterableState,
  { variant: string; key: string; label: string }
> = {
  correct: {
    variant: "outline-success",
    key: "guessQueue.stateFilter.correct",
    label: "Correct",
  },
  intermediate: {
    variant: "outline-warning",
    key: "guessQueue.stateFilter.intermediate",
    label: "Intermediate",
  },
  incorrect: {
    variant: "outline-danger",
    key: "guessQueue.stateFilter.incorrect",
    label: "Incorrect",
  },
  rejected: {
    variant: "outline-secondary",
    key: "guessQueue.stateFilter.rejected",
    label: "Rejected",
  },
};

const StyledTable = styled.div<{ $hasGuessQueue: boolean }>`
  display: grid;
  grid-template-columns:
    [timestamp] auto
    [submitter] minmax(auto, 8em)
    [puzzle] minmax(10em, auto)
    [answer] minmax(10em, auto)
    ${(props) => props.$hasGuessQueue && "[direction] minmax(6em, auto)"}
    ${(props) => props.$hasGuessQueue && "[confidence] minmax(6em, auto)"}
    [status] auto
    ${(props) => props.$hasGuessQueue && "[actions] auto"};
  border-bottom: 1px solid #ddd;
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      grid-template-columns: 100%;
    `,
  )}
`;

const StyledHeaderRow = styled.div`
  display: contents;
`;

const StyledHeader = styled.div`
  position: sticky;
  top: 0;
  background-color: ${({ theme }) => theme.colors.background};
  font-weight: bold;
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      display: none;
    `,
  )}
`;

const StyledRow = styled.div<{ $state: GuessType["state"] }>`
  display: contents;
  margin-bottom: 8px;
  background-color: ${({ theme, $state }) =>
    theme.colors.guess[$state].background};

  &::before {
    content: " ";
    border-top: 1px solid #ddd;
    grid-column: 1 / -1;
  }

  :hover {
    background-color: ${({ theme, $state }) =>
      theme.colors.guess[$state].hoverBackground};
  }
`;

const StyledCell = styled.div`
  overflow: hidden;
  padding: 4px;
  background-color: inherit;
`;

const StyledCopyToClipboardButton = styled(CopyToClipboardButton)`
  padding: 0;
  vertical-align: baseline;
`;

const StyledPuzzleTimestampAndSubmitter = styled.div`
  display: contents;
  background-color: inherit;
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      padding: 4px;
      display: flex;

      & > * {
        padding: 0;
      }
    `,
  )}
`;

const StyledPuzzleTimestamp = styled(StyledCell)`
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      ::after {
        content: " submitted by ";
        white-space: pre;
      }
    `,
  )}
`;

const StyledPuzzleCell = styled(StyledCell)`
  display: flex;
  align-items: start;
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      &::before {
        content: "Puzzle: ";
        white-space: pre;
      }
    `,
  )}
`;

const StyledGuessCell = styled(StyledCell)`
  display: flex;
  align-items: start;
  overflow: hidden;
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      &::before {
        content: "Guess: ";
        white-space: pre;
      }
    `,
  )}
`;

const StyledGuessDetails = styled.div`
  display: contents;
  background-color: inherit;
  ${mediaBreakpointDown(
    compactViewBreakpoint,
    css`
      display: flex;
    `,
  )}
`;

const StyledAdditionalNotes = styled(StyledCell)`
  grid-column: 1 / -1;
  overflow: hidden;

  p {
    margin-bottom: 0;
  }
`;

const GuessBlock = React.memo(
  ({
    canEdit,
    hunt,
    guess,
    createdByDisplayName,
    puzzle,
  }: {
    canEdit: boolean;
    hunt: HuntType;
    guess: GuessType;
    createdByDisplayName: string;
    puzzle: PuzzleType;
  }) => {
    const markPending = useCallback(() => {
      setGuessState.call({ guessId: guess._id, state: "pending" });
    }, [guess._id]);

    const idPrefix = useId();

    const { t } = useTranslation();

    const puzzleTooltip = (
      <Tooltip id={`${idPrefix}-puzzle-tooltip`}>
        {t("guessQueue.openPuzzleTooltip", "Open original puzzle")}
      </Tooltip>
    );
    const discussionTooltip = (
      <Tooltip id={`${idPrefix}-discussion-tooltip`}>
        {t("guessQueue.openDiscussionTooltip", "Open Jolly Roger discussion")}
      </Tooltip>
    );
    const requeueTooltip = (
      <Tooltip id={`${idPrefix}-requeue-tooltip`}>
        {t("guessQueue.returnToQueueTooltip", "Return this guess to the queue")}
      </Tooltip>
    );
    return (
      <StyledRow $state={guess.state}>
        <StyledPuzzleTimestampAndSubmitter>
          <StyledPuzzleTimestamp>
            <CalendarTime date={guess.createdAt} />
          </StyledPuzzleTimestamp>
          <StyledCell>
            <Breakable>{createdByDisplayName}</Breakable>
          </StyledCell>
        </StyledPuzzleTimestampAndSubmitter>
        <StyledPuzzleCell>
          <OverlayTrigger placement="top" overlay={puzzleTooltip}>
            <a
              href={guessURL(hunt, puzzle)}
              target="_blank"
              rel="noopener noreferrer"
              aria-labelledby={`${idPrefix}-puzzle-tooltip`}
            >
              <FontAwesomeIcon icon={faPuzzlePiece} />
            </a>
          </OverlayTrigger>{" "}
          <OverlayTrigger placement="top" overlay={discussionTooltip}>
            <Link to={`/hunts/${puzzle.hunt}/puzzles/${puzzle._id}`}>
              <Breakable>{puzzle.title}</Breakable>
            </Link>
          </OverlayTrigger>
        </StyledPuzzleCell>
        <StyledGuessCell>
          <StyledCopyToClipboardButton
            variant="link"
            aria-label="Copy"
            text={guess.guess}
          >
            <FontAwesomeIcon icon={faCopy} />
          </StyledCopyToClipboardButton>
          <PuzzleAnswer answer={guess.guess} breakable indented />
        </StyledGuessCell>
        {hunt.hasGuessQueue && (
          <StyledGuessDetails>
            <StyledCell>
              <GuessDirectionBadge value={guess.direction} />
            </StyledCell>
            <StyledCell>
              {/* A legacy guess with no confidence recorded reads as low
                  here (the guess history and toast read it as medium) */}
              <GuessConfidenceBadge value={guess.confidence ?? 0} />
            </StyledCell>
          </StyledGuessDetails>
        )}
        <StyledCell>
          <GuessState state={guess.state} />
        </StyledCell>
        {hunt.hasGuessQueue && (
          <StyledCell>
            {canEdit && guess.state !== "pending" && (
              <OverlayTrigger placement="top" overlay={requeueTooltip}>
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={markPending}
                >
                  {t("guessQueue.returnToQueue", "Re-queue")}
                </Button>
              </OverlayTrigger>
            )}
          </StyledCell>
        )}
        {guess.additionalNotes && (
          <Markdown as={StyledAdditionalNotes} text={guess.additionalNotes} />
        )}
      </StyledRow>
    );
  },
);

const HeaderRow = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
`;

const GuessQueuePage = () => {
  const huntId = useParams<"huntId">().huntId!;
  const [searchString, setSearchString] = useSearchString();
  const deferredSearchString = useDeferredValue(searchString);
  // Which non-pending states to list; pending guesses are always shown
  const [shownStates, setShownStates] = useState<GuessQueueFilterableState[]>([
    ...GUESS_QUEUE_FILTERABLE_STATES,
  ]);

  const guessesLoading = useTypedSubscribe(guessesForGuessQueue, { huntId });
  const loading = guessesLoading();

  const hunt = useTracker(() => Hunts.findOne({ _id: huntId }), [huntId]);

  const [explicitShowNotifications, setShowNotifications] =
    useGuessQueueNotificationsForHunt(huntId);
  const setShowNotificationsString = useCallback(
    (value: string) => {
      setShowNotifications(value === "show");
    },
    [setShowNotifications],
  );

  const { t } = useTranslation();

  let pageTitle;
  if (loading || !hunt) {
    pageTitle = `${t("common.loading", "loading")}...`;
  } else if (hunt.hasGuessQueue) {
    pageTitle = t("guessQueue.title.guess", "Guess queue");
  } else {
    pageTitle = t("guessQueue.title.answer", "Answer log");
  }

  useBreadcrumb({ title: pageTitle, path: `/hunts/${huntId}/guesses` });

  const guesses = useObservedFind(
    () =>
      loading
        ? undefined
        : Guesses.find({ hunt: huntId }, { sort: { createdAt: -1 } }),
    [huntId, loading],
  );
  const allPuzzles = useObservedFind(
    () => (loading ? undefined : Puzzles.find({ hunt: huntId })),
    [huntId, loading],
  );
  const puzzles = useMemo(() => {
    if (!allPuzzles) {
      return new Map<string, PuzzleType>();
    }
    return indexedById(allPuzzles);
  }, [allPuzzles]);
  const displayNames = useTracker(
    () => (loading ? new Map<string, string>() : indexedDisplayNames()),
    [loading],
  );
  const canEdit = useTracker(
    () => userHasPermissionForAction(Meteor.user(), hunt, "operateGuessQueue"),
    [hunt],
  );
  // Matches the notification center's default: an assigned role, not the
  // hunt's default roles, turns notifications on until you choose.
  const notifyByDefault = useTracker(
    () =>
      userHasPermissionForAction(Meteor.user(), hunt, "operateGuessQueue", {
        includeDefaultRoles: false,
      }),
    [hunt],
  );
  const showNotifications = explicitShowNotifications ?? notifyByDefault;

  const searchBarRef = useRef<HTMLInputElement>(null);
  useFocusRefOnFindHotkey(searchBarRef);

  const onSearchStringChange: NonNullable<FormControlProps["onChange"]> =
    useCallback(
      (e) => {
        setSearchString(e.currentTarget.value);
      },
      [setSearchString],
    );

  const clearSearch = useCallback(() => {
    setSearchString("");
  }, [setSearchString]);

  const filteredGuesses = useMemo(() => {
    if (!guesses) return [];
    const searchKeys = deferredSearchString
      .split(" ")
      .filter((key) => key.length > 0);
    const matchesSearch =
      searchKeys.length > 0
        ? compileGuessMatcher(puzzles, displayNames, searchKeys)
        : () => true;
    return guesses.filter(
      (guess) =>
        puzzles.has(guess.puzzle) &&
        guessShownInQueue(guess, shownStates) &&
        matchesSearch(guess),
    );
  }, [guesses, puzzles, displayNames, deferredSearchString, shownStates]);

  const idPrefix = useId();

  if (loading || !hunt || !guesses) {
    return <div>{t("common.loading", "loading")}...</div>;
  }

  const directionTooltip = (
    <Tooltip id={`${idPrefix}-direction-tooltip`}>
      Direction this puzzle was solved, ranging from completely backsolved (
      {formatGuessDirection(-10, t)}) to completely forward solved (
      {formatGuessDirection(10, t)})
    </Tooltip>
  );
  const confidenceTooltip = (
    <Tooltip id={`${idPrefix}-confidence-tooltip`}>
      {t(
        "tableHeader.confidenceTooltip",
        "Submitter-estimated likelihood that this answer is correct",
      )}
    </Tooltip>
  );

  return (
    <div>
      <HeaderRow>
        <h1>{pageTitle}</h1>
        {hunt?.hasGuessQueue ? (
          <FormGroup className="mb-3">
            <FormLabel>
              {t("guessQueue.notifications", "Guess queue notifications")}
            </FormLabel>
            <ButtonToolbar>
              <ToggleButtonGroup
                type="radio"
                name="guess-queue-shown"
                value={showNotifications ? "show" : "hide"}
                onChange={setShowNotificationsString}
              >
                <ToggleButton
                  id={`${idPrefix}-guess-queue-shown-hide-button`}
                  variant="outline-info"
                  value="hide"
                >
                  {t("common.off", "Off")}
                </ToggleButton>
                <ToggleButton
                  id={`${idPrefix}-guess-queue-shown-show-button`}
                  variant="outline-info"
                  value="show"
                >
                  {t("common.on", "On")}
                </ToggleButton>
              </ToggleButtonGroup>
            </ButtonToolbar>
          </FormGroup>
        ) : undefined}
      </HeaderRow>
      <FormGroup
        className="mb-3"
        controlId={`${idPrefix}-guess-search`}
        style={{ flex: "1" }}
      >
        <InputGroup>
          <FormControl
            as="input"
            type="text"
            ref={searchBarRef}
            placeholder={t(
              "guessQueue.filterBy",
              "Filter by title, answer, or submitter",
            )}
            value={searchString}
            onChange={onSearchStringChange}
          />
          <Button variant="secondary" onClick={clearSearch}>
            <FontAwesomeIcon icon={faEraser} />
          </Button>
        </InputGroup>
      </FormGroup>
      <FormGroup className="mb-3">
        <FormLabel id={`${idPrefix}-state-filter-label`}>
          {t("guessQueue.stateFilter.label", "Guesses to show")}
        </FormLabel>
        <ButtonToolbar>
          <ResponsiveToggleButtonGroup
            type="checkbox"
            value={shownStates}
            onChange={setShownStates}
            aria-labelledby={`${idPrefix}-state-filter-label`}
          >
            {GUESS_QUEUE_FILTERABLE_STATES.map((state) => {
              const { variant, key, label } = STATE_FILTER_BUTTONS[state];
              return (
                <ToggleButton
                  key={state}
                  id={`${idPrefix}-state-filter-${state}`}
                  variant={variant}
                  value={state}
                >
                  {t(key, label)}
                </ToggleButton>
              );
            })}
          </ResponsiveToggleButtonGroup>
        </ButtonToolbar>
      </FormGroup>
      <StyledTable $hasGuessQueue={hunt.hasGuessQueue}>
        <StyledHeaderRow>
          <StyledHeader>
            {t("guessQueue.tableHeader.time", "Time")}
          </StyledHeader>
          <StyledHeader>
            {t("guessQueue.tableHeader.submitter", "Submitter")}
          </StyledHeader>
          <StyledHeader>
            {t("guessQueue.tableHeader.puzzle", "Puzzle")}
          </StyledHeader>
          <StyledHeader>
            {t("guessQueue.tableHeader.answer", "Answer")}
          </StyledHeader>
          {hunt.hasGuessQueue && (
            <>
              <OverlayTrigger placement="top" overlay={directionTooltip}>
                <StyledHeader>
                  {t("guessQueue.tableHeader.direction", "Direction")}
                </StyledHeader>
              </OverlayTrigger>
              <OverlayTrigger placement="top" overlay={confidenceTooltip}>
                <StyledHeader>
                  {t("guessQueue.tableHeader.confidence", "Confidence")}
                </StyledHeader>
              </OverlayTrigger>
            </>
          )}
          <StyledHeader>
            {t("guessQueue.tableHeader.status", "Status")}
          </StyledHeader>
          {hunt.hasGuessQueue && <StyledHeader>&nbsp;</StyledHeader>}
        </StyledHeaderRow>
        {filteredGuesses.map((guess) => {
          return (
            <GuessBlock
              key={guess._id}
              hunt={hunt}
              guess={guess}
              createdByDisplayName={displayNames.get(guess.createdBy) ?? "???"}
              puzzle={puzzles.get(guess.puzzle)!}
              canEdit={canEdit}
            />
          );
        })}
      </StyledTable>
    </div>
  );
};

export default GuessQueuePage;
