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
  canDestroy,
  addPuzzleCallback,
  showViewers,
  viewers,
}: {
  section: PuzzleListSection;
  collapse: PuzzleListCollapse;
  bookmarked: Set<string>;
  allTags: TagType[];
  canUpdate: boolean;
  canDestroy: boolean;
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

  const contents = (
    <>
      <PuzzleList
        puzzles={section.puzzles}
        bookmarked={bookmarked}
        allTags={allTags}
        canUpdate={canUpdate}
        canDestroy={canDestroy}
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
          canDestroy={canDestroy}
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
        data-group-name={
          section.kind === "tag" ? section.tags[0].name : undefined
        }
        onClick={() => collapse.toggle(section.key)}
      >
        <FontAwesomeIcon icon={collapsed ? faCaretRight : faCaretDown} />
        {section.kind === "tag" && (
          <>
            {section.tags.map((tag) => (
              <Tag
                key={tag._id}
                tag={tag}
                linkToSearch={false}
                popoverRelated={false}
              />
            ))}
            {section.progress.unsolved + section.progress.solved > 0 && (
              <UnsolvedCountBadge bg="secondary">
                {t(
                  "puzzleList.unsolvedInGroup",
                  "{{unsolved}} of {{count}} puzzles unsolved",
                  {
                    unsolved: section.progress.unsolved,
                    count: section.progress.unsolved + section.progress.solved,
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
              "puzzleList.deletedPuzzlesGroup.admin",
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
