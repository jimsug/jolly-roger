import { faPlus } from "@fortawesome/free-solid-svg-icons/faPlus";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { MouseEvent } from "react";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { PuzzleListSection } from "../../../../lib/buildPuzzleList";
import type { GroupProgress } from "../../../../lib/fork/forkPuzzleList";
import { useForkPuzzleList } from "./context";

const UnsolvedCountBadge = styled(Badge)`
  display: inline-flex;
  align-items: center;
  line-height: 24px;
  margin: 2px 4px 2px 0;
  padding: 0 6px;
  border-radius: 4px;
  vertical-align: top;
`;

const AddPuzzleButton = styled(Button)`
  margin: 2px 4px 2px 0;
  padding: 2px 6px;
  border-radius: 4px;
  vertical-align: top;
`;

// After a group's tags in its header: how many of its puzzles are unsolved,
// and a button to add a puzzle pre-tagged with its tag and those of any
// enclosing groups.
const SectionHeaderExtras = ({
  section,
}: {
  // With progress when it came from buildForkPuzzleList
  section: PuzzleListSection & { progress?: GroupProgress };
}) => {
  const { t } = useTranslation();
  const addPuzzleCallback = useForkPuzzleList()?.addPuzzleCallback;

  if (section.kind !== "tag") {
    return null;
  }

  const onAddPuzzle = (event: MouseEvent<HTMLButtonElement>) => {
    // Don't also toggle the section.
    event.stopPropagation();
    addPuzzleCallback?.([...new Set(section.suppressedTagIds)]);
  };

  const { progress } = section;
  return (
    <>
      {progress && progress.unsolved + progress.solved > 0 && (
        <UnsolvedCountBadge bg="secondary">
          {t(
            "puzzleList.unsolvedInGroup",
            "{{unsolved}} of {{count}} puzzles unsolved",
            {
              unsolved: progress.unsolved,
              count: progress.unsolved + progress.solved,
            },
          )}
        </UnsolvedCountBadge>
      )}
      {addPuzzleCallback && (
        <AddPuzzleButton
          size="sm"
          variant="outline-secondary"
          onClick={onAddPuzzle}
        >
          <FontAwesomeIcon icon={faPlus} />{" "}
          {t("puzzleList.addPuzzleHere", "Add puzzle here")}
        </AddPuzzleButton>
      )}
    </>
  );
};

export default SectionHeaderExtras;
