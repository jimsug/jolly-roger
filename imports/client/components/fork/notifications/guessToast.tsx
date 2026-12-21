import { faKey } from "@fortawesome/free-solid-svg-icons/faKey";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useEffect, useId, useState } from "react";
import Alert from "react-bootstrap/Alert";
import type { ButtonProps } from "react-bootstrap/Button";
import Button from "react-bootstrap/Button";
import ButtonGroup from "react-bootstrap/ButtonGroup";
import Dropdown from "react-bootstrap/Dropdown";
import DropdownItem from "react-bootstrap/DropdownItem";
import DropdownMenu from "react-bootstrap/DropdownMenu";
import DropdownToggle from "react-bootstrap/DropdownToggle";
import Form from "react-bootstrap/Form";
import { useTranslation } from "react-i18next";
import ReactTextareaAutosize from "react-textarea-autosize";
import styled from "styled-components";
import correctedAnswer from "../../../../lib/correctedAnswer";
import type { GuessType } from "../../../../lib/models/Guesses";
import setGuessState from "../../../../methods/setGuessState";
import { useOperatorActionsHiddenForHunt } from "../../../hooks/persisted-state";
import { GuessConfidenceBadge, GuessDirectionBadge } from "../guessLevels";
import {
  SettingsItemHelp,
  ToastActionBar,
  ToastActionError,
  ToastActionItem,
  ToastRow,
  ToastSettings,
} from "./toastChrome";

// The fork's additions to upstream's guess toast (GuessMessage): a key icon,
// a settings cog, level badges, a cap on long answers, and "Correct with
// edit", which marks the guess correct with HQ's spelling of the answer.

// A long answer is cut off rather than stretching the toast.
export const GuessAnswerRow = styled(ToastRow)`
  max-height: 15rem;
  overflow: hidden;
`;

// A guess's direction and confidence as a badge each.
const GuessDetailBadges = ({ guess }: { guess: GuessType }) => (
  <>
    <ToastActionItem className="align-items-center">
      <GuessDirectionBadge value={guess.direction} />
    </ToastActionItem>
    <ToastActionItem className="align-items-center">
      <GuessConfidenceBadge value={guess.confidence} />
    </ToastActionItem>
  </>
);

const GuessToastSettings = ({ id, huntId }: { id: string; huntId: string }) => {
  const { t } = useTranslation();
  const [, setOperatorActionsHidden] = useOperatorActionsHiddenForHunt(huntId);
  const switchToSolverView = useCallback(() => {
    setOperatorActionsHidden(true);
  }, [setOperatorActionsHidden]);

  return (
    <ToastSettings id={id}>
      <DropdownItem onClick={switchToSolverView}>
        {t(
          "notification.guessMessage.switchToSolver",
          "Switch to Solver view for this hunt",
        )}
        <SettingsItemHelp className="text-muted">
          {t(
            "notification.guessMessage.switchToSolverHelp",
            "Hides guess alerts and edit controls. To bring them back, choose Deputy on the puzzle list or “Switch to Deputy” in the profile menu.",
          )}
        </SettingsItemHelp>
      </DropdownItem>
    </ToastSettings>
  );
};

// Upstream's stage-two choice ("correct" here means the edit form is open)
type NextState = GuessType["state"] | undefined;

// What the Correct button needs from the correct-with-edit state
export type CorrectWithEdit = {
  menuId: string;
  // The edit form is open
  active: boolean;
  // Closes the edit form, which is what clicking Correct does while it's open
  backOut: () => void;
  // Opens or closes the edit form, from the button's menu
  toggle: () => void;
};

// Upstream's Correct button, split so its menu offers "Correct with edit".
// Upstream's props pass through to the main button.
export const CorrectWithEditButton = ({
  editing,
  onClick,
  children,
  ...buttonProps
}: ButtonProps & { editing: CorrectWithEdit }) => {
  const { t } = useTranslation();

  return (
    <Dropdown as={ButtonGroup} className="flex-grow-1">
      <Button
        {...buttonProps}
        active={editing.active}
        onClick={editing.active ? editing.backOut : onClick}
      >
        {children}
      </Button>
      <DropdownToggle
        split
        variant={buttonProps.variant}
        size={buttonProps.size}
        disabled={buttonProps.disabled}
        id={editing.menuId}
      />
      <DropdownMenu align="end">
        <DropdownItem onClick={editing.toggle}>
          {t("notification.guessMessage.correctWithEdit", "Correct with edit")}…
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
};

const CorrectWithEditForm = ({
  idPrefix,
  guess,
  disabled,
  editedAnswer,
  onEditedAnswerChange,
  confirmPending,
  pending,
  error,
  submit,
}: {
  idPrefix: string;
  guess: GuessType;
  disabled: boolean;
  editedAnswer: string;
  onEditedAnswerChange: React.ChangeEventHandler<HTMLTextAreaElement>;
  confirmPending: boolean;
  pending: boolean;
  error: string | undefined;
  submit: () => void;
}) => {
  const { t } = useTranslation();

  const onKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> =
    useCallback(
      (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          submit();
        }
      },
      [submit],
    );
  // The form has no submit button, so the browser would submit it (a full
  // page load) on Enter in the text input
  const onSubmit = useCallback((e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
  }, []);

  return (
    <Form onSubmit={onSubmit}>
      <ToastRow>
        {t(
          "notification.guessMessage.correctWithEditInstruction",
          "Enter the corrected answer to this puzzle as provided by HQ (or just submit to mark it correct).",
        )}
      </ToastRow>
      {confirmPending && (
        <Alert variant="warning" transition={false}>
          <strong>
            {t("notification.guessMessage.confirmEditHeading", "Are you sure?")}
          </strong>{" "}
          {t(
            "notification.guessMessage.confirmEditBody",
            "You are changing more than just the spacing of this answer. Check it and submit it again to confirm.",
          )}
        </Alert>
      )}
      <ToastRow>
        <Form.Group controlId={`${idPrefix}-original-answer`}>
          <Form.Label>
            {t("notification.guessMessage.originalAnswer", "Original answer:")}
          </Form.Label>
          <Form.Control type="text" readOnly value={guess.guess} />
        </Form.Group>
      </ToastRow>
      <ToastRow>
        <Form.Group controlId={`${idPrefix}-corrected-answer`}>
          <Form.Label>
            {t("notification.guessMessage.correctedAnswer", "Your correction:")}
          </Form.Label>
          <ToastRow>
            <ReactTextareaAutosize
              id={`${idPrefix}-corrected-answer`}
              minRows={1}
              className="form-control"
              autoFocus
              disabled={disabled}
              value={editedAnswer}
              onChange={onEditedAnswerChange}
              onKeyDown={onKeyDown}
            />
          </ToastRow>
        </Form.Group>
      </ToastRow>
      <ToastActionBar>
        <ToastActionItem>
          <Button
            variant="outline-secondary"
            size="sm"
            disabled={disabled || pending}
            onClick={submit}
          >
            {t("notification.guessMessage.save", "Save (or press Enter)")}
          </Button>
        </ToastActionItem>
      </ToastActionBar>
      <ToastActionError error={error} />
    </Form>
  );
};

// The fork's pieces of a guess toast, for upstream's GuessMessage to place.
// nextState and setNextState are GuessMessage's own: the edit form is its
// "correct" stage two, beside upstream's intermediate and rejected ones.
export const useForkGuessToast = (
  guess: GuessType,
  canOperate: boolean,
  nextState: NextState,
  setNextState: React.Dispatch<React.SetStateAction<NextState>>,
) => {
  const idPrefix = useId();

  const [editedAnswer, setEditedAnswer] = useState("");
  const onEditedAnswerChange: React.ChangeEventHandler<HTMLTextAreaElement> =
    useCallback((e) => {
      setEditedAnswer(e.target.value);
    }, []);
  // A correction that changes more than the spacing of the guess has to be
  // submitted twice; this is the one waiting on its second submit.
  const [confirmPendingFor, setConfirmPendingFor] = useState<string>();
  // A correct-with-edit submission in flight, and the error the last one
  // failed with
  const [correctionPending, setCorrectionPending] = useState(false);
  const [correctionError, setCorrectionError] = useState<string>();

  // Any change of stage two (including upstream's toggles) starts the
  // confirmation over
  useEffect(() => {
    setConfirmPendingFor(undefined);
  }, [nextState]);

  const backOut = useCallback(() => {
    setNextState(undefined);
  }, [setNextState]);
  const toggle = useCallback(() => {
    setNextState((state) => (state === "correct" ? undefined : "correct"));
  }, [setNextState]);

  const markCorrectWithEdit = useCallback(
    (correctAnswer?: string) => {
      setCorrectionPending(true);
      setCorrectionError(undefined);
      setGuessState.call(
        {
          guessId: guess._id,
          state: "correct",
          ...(correctAnswer === undefined ? {} : { correctAnswer }),
        },
        (error) => {
          setCorrectionPending(false);
          setCorrectionError(error?.message);
        },
      );
    },
    [guess._id],
  );

  const submit = useCallback(() => {
    if (correctionPending) return;
    const correction = correctedAnswer(editedAnswer, guess.guess);
    if (!correction) {
      markCorrectWithEdit();
      return;
    }
    if (
      correction.changesMoreThanSpacing &&
      confirmPendingFor !== correction.answer
    ) {
      setConfirmPendingFor(correction.answer);
      return;
    }
    markCorrectWithEdit(correction.answer);
  }, [
    guess.guess,
    editedAnswer,
    confirmPendingFor,
    correctionPending,
    markCorrectWithEdit,
  ]);

  const correctWithEdit: CorrectWithEdit = {
    menuId: `${idPrefix}-correct-options`,
    active: nextState === "correct",
    backOut,
    toggle,
  };

  return {
    icon: <FontAwesomeIcon icon={faKey} className="me-2" />,
    settings: (
      <GuessToastSettings id={`${idPrefix}-settings`} huntId={guess.hunt} />
    ),
    badges: <GuessDetailBadges guess={guess} />,
    correctWithEdit,
    // Upstream's stage-two section while the edit form is open
    correctForm:
      nextState === "correct" ? (
        <CorrectWithEditForm
          idPrefix={idPrefix}
          guess={guess}
          disabled={guess.state !== "pending" || !canOperate}
          editedAnswer={editedAnswer}
          onEditedAnswerChange={onEditedAnswerChange}
          confirmPending={confirmPendingFor !== undefined}
          pending={correctionPending}
          error={correctionError}
          submit={submit}
        />
      ) : undefined,
  };
};
