import { useCallback, useId, useState } from "react";
import ButtonToolbar from "react-bootstrap/ButtonToolbar";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import ToggleButton from "react-bootstrap/ToggleButton";
import { useTranslation } from "react-i18next";
import type { GuessQueueFilterableState } from "../../../../lib/guessShownInQueue";
import guessShownInQueue, {
  GUESS_QUEUE_FILTERABLE_STATES,
} from "../../../../lib/guessShownInQueue";
import type { GuessType } from "../../../../lib/models/Guesses";
import ResponsiveToggleButtonGroup from "../../styling/ResponsiveToggleButtonGroup";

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

// The guess queue's filter by state: which guesses it lists, and the
// checkboxes that choose. Pending guesses are always listed.
export const useGuessStateFilter = () => {
  const { t } = useTranslation();
  const idPrefix = useId();
  const [shownStates, setShownStates] = useState<GuessQueueFilterableState[]>([
    ...GUESS_QUEUE_FILTERABLE_STATES,
  ]);

  const shownGuesses = useCallback(
    (guesses: GuessType[]) =>
      guesses.filter((guess) => guessShownInQueue(guess, shownStates)),
    [shownStates],
  );

  const filter = (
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
  );

  return [shownGuesses, filter] as const;
};
