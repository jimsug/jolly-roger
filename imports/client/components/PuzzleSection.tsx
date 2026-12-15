import { faCaretDown } from "@fortawesome/free-solid-svg-icons/faCaretDown";
import { faCaretRight } from "@fortawesome/free-solid-svg-icons/faCaretRight";
import { faPlus } from "@fortawesome/free-solid-svg-icons/faPlus";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { MouseEvent } from "react";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { PuzzleListSection } from "../../lib/buildPuzzleList";
import type { TagType } from "../../lib/models/Tags";
import type { PuzzleViewers } from "../../lib/puzzleViewers";
import { computeSolvedness } from "../../lib/solvedness";
import type { PuzzleListCollapse } from "../hooks/usePuzzleListCollapse";
import PuzzleList from "./PuzzleList";
import Tag from "./Tag";

const PuzzleGroupDiv = styled.div`
  &:not(:last-child) {
    margin-bottom: 16px;
  }
`;

const PuzzleGroupHeader = styled.div`
  display: block;

  &:hover {
    cursor: pointer;
  }

  min-height: 32px;
`;

const PuzzleListWrapper = styled.div`
  padding-left: 1.25em;
`;

const SectionLabel = styled.div`
  display: inline-flex;
  align-items: center;
  line-height: 24px;
  margin: 2px 4px 2px 0;
  padding: 0 6px;
`;

const MutedSectionLabel = styled(SectionLabel)`
  color: #808080;
`;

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

const PuzzleSection = ({
  section,
  collapse,
  bookmarked,
  allTags,
  canUpdate,
  addPuzzleCallback,
  showViewers,
  viewers,
}: {
  section: PuzzleListSection;
  collapse: PuzzleListCollapse;
  bookmarked: Set<string>;
  allTags: TagType[];
  canUpdate: boolean;
  // If present, a tag section's header offers to add a puzzle pre-tagged
  // with its tag and those of any enclosing sections.
  addPuzzleCallback?: (tagIds: string[]) => void;
  showViewers?: boolean;
  viewers?: Record<string, PuzzleViewers>;
}) => {
  const collapsed = collapse.isCollapsed(section.key);

  const { t } = useTranslation();

  const onAddPuzzle = (event: MouseEvent<HTMLButtonElement>) => {
    // Don't also toggle the section.
    event.stopPropagation();
    addPuzzleCallback?.([...new Set(section.suppressedTagIds)]);
  };

  // Puzzles that can't be solved (administrivia) don't count either way.
  const unsolvedCount = section.puzzles.filter(
    (p) => computeSolvedness(p) === "unsolved",
  ).length;
  const solvedCount = section.puzzles.filter(
    (p) => computeSolvedness(p) === "solved",
  ).length;

  const contents = (
    <>
      <PuzzleList
        puzzles={section.puzzles}
        bookmarked={bookmarked}
        allTags={allTags}
        canUpdate={canUpdate}
        suppressTags={section.suppressedTagIds}
        showViewers={showViewers}
        viewers={viewers}
      />
      {section.subsections.map((subsection) => (
        <PuzzleSection
          key={subsection.key}
          section={subsection}
          collapse={collapse}
          bookmarked={bookmarked}
          allTags={allTags}
          canUpdate={canUpdate}
          addPuzzleCallback={addPuzzleCallback}
          showViewers={showViewers}
          viewers={viewers}
        />
      ))}
    </>
  );

  if (section.kind === "all") {
    return contents;
  }

  return (
    <PuzzleGroupDiv>
      <PuzzleGroupHeader
        data-group-name={section.kind === "tag" ? section.tag.name : undefined}
        onClick={() => collapse.toggle(section.key)}
      >
        <FontAwesomeIcon icon={collapsed ? faCaretRight : faCaretDown} />
        {section.kind === "tag" && (
          <>
            <Tag
              tag={section.tag}
              linkToSearch={false}
              popoverRelated={false}
            />
            {unsolvedCount + solvedCount > 0 && (
              <UnsolvedCountBadge bg="secondary">
                {t(
                  "puzzleList.unsolvedInGroup",
                  "{{unsolved}} of {{count}} puzzles unsolved",
                  {
                    unsolved: unsolvedCount,
                    count: unsolvedCount + solvedCount,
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
        )}
        {section.kind === "bookmarked" && (
          <SectionLabel>
            {t("puzzleList.bookmarked", "Bookmarked")}
          </SectionLabel>
        )}
        {section.kind === "ungrouped" && (
          <MutedSectionLabel>
            {`(${t("puzzleList.noGroupSpecified", "no group specified")})`}
          </MutedSectionLabel>
        )}
        {section.kind === "deleted" && (
          <MutedSectionLabel>
            {t(
              "puzzleList.deletedPuzzlesGroup",
              "Deleted puzzles (admin only)",
            )}
          </MutedSectionLabel>
        )}
      </PuzzleGroupHeader>
      {collapsed ? null : <PuzzleListWrapper>{contents}</PuzzleListWrapper>}
    </PuzzleGroupDiv>
  );
};

export default PuzzleSection;
