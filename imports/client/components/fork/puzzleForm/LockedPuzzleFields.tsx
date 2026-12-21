import type React from "react";
import Col from "react-bootstrap/Col";
import FormCheck from "react-bootstrap/FormCheck";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import FormText from "react-bootstrap/FormText";
import Row from "react-bootstrap/Row";
import { useTranslation } from "react-i18next";

// The puzzle form's Locked box, and the summary members see while it's
// locked. Only shown while the hunt allows unlockable puzzles.
const LockedPuzzleFields = ({
  idPrefix,
  locked,
  lockedSummary,
  disabled,
  onLockedChange,
  onLockedSummaryChange,
}: {
  idPrefix: string;
  locked: boolean;
  lockedSummary: string;
  disabled: boolean;
  onLockedChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onLockedSummaryChange: NonNullable<FormControlProps["onChange"]>;
}) => {
  const { t } = useTranslation();

  return (
    <>
      <hr />
      <FormGroup as={Row} className="mb-3">
        <Col xs={{ span: 9, offset: 3 }}>
          <FormCheck
            id={`${idPrefix}-locked`}
            label={t("puzzle.edit.locked", "Locked")}
            type="checkbox"
            checked={locked}
            disabled={disabled}
            onChange={onLockedChange}
          />
          <FormText>
            {t(
              "puzzle.edit.lockedHelp",
              `A locked puzzle is one the team hasn't unlocked yet.
                    Members can register interest in it, and an operator
                    unlocks it here once it has been.`,
            )}
          </FormText>
        </Col>
      </FormGroup>
      {locked && (
        <FormGroup
          as={Row}
          className="mb-3"
          controlId={`${idPrefix}-locked-summary`}
        >
          <FormLabel column xs={3}>
            {t("puzzle.edit.lockedSummary", "Locked summary")}
          </FormLabel>
          <Col xs={9}>
            <FormControl
              type="text"
              disabled={disabled}
              onChange={onLockedSummaryChange}
              value={lockedSummary}
              placeholder={t(
                "puzzle.edit.lockedSummaryPlaceholder",
                "e.g. Pictures of two quizzes somewhere on campus",
              )}
            />
          </Col>
        </FormGroup>
      )}
    </>
  );
};

export default LockedPuzzleFields;
