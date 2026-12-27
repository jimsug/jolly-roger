import Badge from "react-bootstrap/Badge";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { PuzzleListSection } from "../../../../lib/buildPuzzleList";
import type { GroupProgress } from "../../../../lib/fork/forkPuzzleList";

const UnsolvedCountBadge = styled(Badge)`
  display: inline-flex;
  align-items: center;
  line-height: 24px;
  margin: 2px 4px 2px 0;
  padding: 0 6px;
  border-radius: 4px;
  vertical-align: top;
`;

// After a group's tags in its header: how many of its puzzles are unsolved.
// Upstream's PuzzleSection adds the button to add a puzzle to the group.
const SectionHeaderExtras = ({
  section,
}: {
  // With progress when it came from buildForkPuzzleList
  section: PuzzleListSection & { progress?: GroupProgress };
}) => {
  const { t } = useTranslation();

  if (section.kind !== "tag") {
    return null;
  }

  const { progress } = section;
  if (!progress || progress.unsolved + progress.solved === 0) {
    return null;
  }
  return (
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
  );
};

export default SectionHeaderExtras;
