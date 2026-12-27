import { useTracker } from "meteor/react-meteor-data";
import { useId } from "react";
import Alert from "react-bootstrap/Alert";
import Col from "react-bootstrap/Col";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import Row from "react-bootstrap/Row";
import ToggleButton from "react-bootstrap/ToggleButton";
import ToggleButtonGroup from "react-bootstrap/ToggleButtonGroup";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { notifiesOfGuessesByDefault } from "../../../../lib/fork/permissions";
import Hunts from "../../../../lib/models/Hunts";
import { userHasPermissionForAction } from "../../../../lib/permission_stubs";
import {
  useGuessQueueNotificationsForHunt,
  useOperatorActionsHidden,
} from "../../../hooks/persisted-state";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import {
  GUESS_CONFIDENCE_LEVELS,
  GUESS_DIRECTION_LEVELS,
} from "../guessLevels";

// New guesses start out as a confident forward solve, the common case, so
// both are already set
export const DEFAULT_GUESS_DIRECTION = 10;
export const DEFAULT_GUESS_CONFIDENCE = 100;

// Block-level, so the help text goes underneath, and wrapping, so every
// option stays on screen in a phone-width modal
const GuessToggleButtonGroup = styled(ToggleButtonGroup)`
  display: flex;
  flex-wrap: wrap;
  width: fit-content;
`;

// The fork's direction and confidence pickers, a few named levels in place of
// upstream's sliders
export const ForkGuessLevelInputs = ({
  direction,
  confidence,
  onDirection,
  onConfidence,
  disabled,
}: {
  direction: number;
  confidence: number;
  onDirection: (value: number) => void;
  onConfidence: (value: number) => void;
  disabled: boolean | undefined;
}) => {
  const { t } = useTranslation();
  const idPrefix = useId();
  return (
    <>
      <FormGroup as={Row} className="mb-3">
        <FormLabel column xs={3} id={`${idPrefix}-guess-direction-label`}>
          {t("puzzle.answerOrGuess.direction", "Solve direction")}:
        </FormLabel>
        <Col xs={9}>
          <GuessToggleButtonGroup
            type="radio"
            name={`${idPrefix}-guess-direction`}
            aria-labelledby={`${idPrefix}-guess-direction-label`}
            value={direction}
            onChange={onDirection}
          >
            {GUESS_DIRECTION_LEVELS.map(({ level, value, toggle }) => (
              <ToggleButton
                key={level}
                id={`${idPrefix}-guess-direction-${level}`}
                variant={toggle.variant}
                value={value}
                disabled={disabled}
              >
                {t(toggle.key, toggle.label)}
              </ToggleButton>
            ))}
          </GuessToggleButtonGroup>
          <FormText>
            {t(
              "puzzle.answerOrGuess.directionOptionsHelp",
              "Select the direction of your solve.",
            )}
          </FormText>
        </Col>
      </FormGroup>

      <FormGroup as={Row} className="mb-3">
        <FormLabel column xs={3} id={`${idPrefix}-guess-confidence-label`}>
          {t("puzzle.answerOrGuess.confidence", "Confidence")}
        </FormLabel>
        <Col xs={9}>
          <GuessToggleButtonGroup
            type="radio"
            name={`${idPrefix}-guess-confidence`}
            aria-labelledby={`${idPrefix}-guess-confidence-label`}
            value={confidence}
            onChange={onConfidence}
          >
            {GUESS_CONFIDENCE_LEVELS.map(({ level, value, toggle }) => (
              <ToggleButton
                key={level}
                id={`${idPrefix}-guess-confidence-${level}`}
                variant={toggle.variant}
                value={value}
                disabled={disabled}
              >
                {t(toggle.key, toggle.label)}
              </ToggleButton>
            ))}
          </GuessToggleButtonGroup>
          <FormText>
            {t(
              "puzzle.answerOrGuess.confidenceOptionsHelp",
              "Tell us how confident you are about your guess.",
            )}
          </FormText>
        </Col>
      </FormGroup>
    </>
  );
};

// Operators mark guesses from the notification toasts. Those reach anyone who
// may operate the queue and follows it (by default, those whose assigned role
// lets them, not the hunt's default roles), and stay hidden while the
// operator interface is off. Only an explicit switch to Solver view hides the
// toasts (see NotificationCenter), not the mode someone starts in.
export const ForkGuessOperatorHint = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const [followsGuessQueue] = useGuessQueueNotificationsForHunt(huntId);
  const user = useMeteorUser();
  const getsGuessToasts = useTracker(() => {
    const hunt = Hunts.findOne(huntId);
    return (
      userHasPermissionForAction(user, hunt, "operateGuessQueue") &&
      (followsGuessQueue ?? notifiesOfGuessesByDefault(user, hunt))
    );
  }, [huntId, followsGuessQueue, user]);
  const [operatorActionsHiddenByHunt] = useOperatorActionsHidden();
  if (!getsGuessToasts) {
    return null;
  }
  return (
    <Alert variant="info" className="mt-3">
      {operatorActionsHiddenByHunt[huntId]
        ? t(
            "puzzle.answerOrGuess.operatorHint.switchToDeputy",
            'To mark answers correct or incorrect, use the popup alerts. To see alerts, turn on Deputy View: open the profile menu in the top-right, and choose "Switch to Deputy".',
          )
        : t(
            "puzzle.answerOrGuess.operatorHint.reload",
            "To mark answers correct or incorrect, use the popup alerts. If you've dismissed them, reload the page.",
          )}
    </Alert>
  );
};
