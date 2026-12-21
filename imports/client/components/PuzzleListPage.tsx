import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons/faCaretDown";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  Fragment,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
} from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router";
import styled, { css } from "styled-components";
import {
  buildPuzzleList,
  type PuzzleListSection,
} from "../../lib/buildPuzzleList";
import isAdmin from "../../lib/isAdmin";
import Bookmarks from "../../lib/models/Bookmarks";
import Hunts from "../../lib/models/Hunts";
import type { PuzzleType } from "../../lib/models/Puzzles";
import Puzzles from "../../lib/models/Puzzles";
import Tags from "../../lib/models/Tags";
import { userHasPermissionForAction } from "../../lib/permission_stubs";
import puzzleActivityForHunt from "../../lib/publications/puzzleActivityForHunt";
import puzzleInterestsForHunt from "../../lib/publications/puzzleInterestsForHunt";
import puzzlesForPuzzleList from "../../lib/publications/puzzlesForPuzzleList";
import { findPuzzleForUrl } from "../../lib/puzzleUrl";
import { compileForkPuzzleMatcher } from "../fork/search";
import { useBreadcrumb } from "../hooks/breadcrumb";
import {
  useHuntPuzzleListDisplayMode,
  useHuntPuzzleListLockedDisplayMode,
  useHuntPuzzleListShowSolved,
  useHuntPuzzleListShowViewers,
  useOperatorActionsHiddenForHunt,
} from "../hooks/persisted-state";
import useIsOffsite from "../hooks/useIsOffsite";
import usePuzzleListCollapse, {
  type PuzzleListCollapse,
} from "../hooks/usePuzzleListCollapse";
import usePuzzleViewers from "../hooks/usePuzzleViewers";
import useSearchString from "../hooks/useSearchString";
import useTagSynonyms from "../hooks/useTagSynonyms";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import indexedDisplayNames from "../indexedDisplayNames";
import {
  HuntHasWhiteboardContext,
  useHuntHasWhiteboard,
} from "./board/ShowOnBoardLink";
import HuntNav from "./HuntNav";
import HuntPuzzlesLoadingContext from "./HuntPuzzlesLoadingContext";
import PuzzleListControls from "./PuzzleListControls";
import type { PuzzleModalFormHandle } from "./PuzzleModalForm";
import PuzzleSection from "./PuzzleSection";
import { mediaBreakpointDown } from "./styling/responsive";
import { TAG_KIND_ICONS } from "./tagKindIcons";

const PuzzleListToolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 0.5em;
`;

const ListHeading = styled.h5`
  margin-top: 1em;
`;

const HuntNavWrapper = styled.div`
  display: none;
  ${mediaBreakpointDown(
    "sm",
    css`
      display: flex;
      width: 100%;
      margin-bottom: 8px;
    `,
  )}
`;

const anyCollapsed = (
  sections: PuzzleListSection[],
  collapse: PuzzleListCollapse,
): boolean =>
  sections.some(
    (section) =>
      collapse.isCollapsed(section.key) ||
      anyCollapsed(section.subsections, collapse),
  );

const PuzzleListView = ({
  huntId,
  canUpdate,
  canDestroy,
  showDeleted,
}: {
  huntId: string;
  canUpdate: boolean;
  canDestroy: boolean;
  // Global admins get a group of the hunt's deleted puzzles
  showDeleted: boolean;
}) => {
  const allPuzzles = useTracker(
    () => Puzzles.find({ hunt: huntId, kind: { $ne: "whiteboard" } }).fetch(),
    [huntId],
  );
  const allTags = useTracker(
    () => Tags.find({ hunt: huntId }).fetch(),
    [huntId],
  );
  const bookmarked = useTracker(() => {
    const bookmarks = Bookmarks.find({ hunt: huntId, user: Meteor.userId()! })
      .fetch()
      .map((b) => b.puzzle);
    return new Set(bookmarks);
  }, [huntId]);
  const allowUnlockablePuzzles = useTracker(
    () => Hunts.findOne(huntId)?.allowUnlockablePuzzles ?? false,
    [huntId],
  );

  const [operatorActionsHidden, setOperatorActionsHidden] =
    useOperatorActionsHiddenForHunt(huntId);

  const deletedPuzzles = useTracker(
    () =>
      !showDeleted || operatorActionsHidden
        ? undefined
        : Puzzles.findDeleted({ hunt: huntId }).fetch(),
    [showDeleted, huntId, operatorActionsHidden],
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const [searchString, setSearchString] = useSearchString();
  const deferredSearchString = useDeferredValue(searchString);
  const addModalRef = useRef<PuzzleModalFormHandle>(null);
  const [displayMode, setDisplayMode] = useHuntPuzzleListDisplayMode(huntId);
  const [showSolved, setShowSolved] = useHuntPuzzleListShowSolved(huntId);
  const [lockedDisplayMode, setLockedDisplayMode] =
    useHuntPuzzleListLockedDisplayMode(huntId);
  const [viewersShown, setViewersShown] = useHuntPuzzleListShowViewers(huntId);
  const collapse = usePuzzleListCollapse(huntId, deferredSearchString !== "");
  // Puzzles that need someone on site sink for remote hunters
  const isOffsite = useIsOffsite();
  const tagSynonyms = useTagSynonyms();

  // Who is on each puzzle, while the column is shown. The puzzle rows read
  // the users themselves from the display name and avatar subscriptions this
  // makes.
  const viewersByPuzzle = usePuzzleViewers(huntId, viewersShown);
  const displayNames = useTracker(
    () => (viewersShown ? indexedDisplayNames() : new Map<string, string>()),
    [viewersShown],
  );
  // Lets the filter box find puzzles by who is on them
  const viewerNames = useMemo(() => {
    if (!viewersByPuzzle) {
      return undefined;
    }
    return (puzzle: PuzzleType) => {
      const viewers = viewersByPuzzle[puzzle._id];
      if (!viewers) {
        return [];
      }
      return [
        ...viewers.rtcViewers,
        ...viewers.activeViewers,
        ...viewers.passiveViewers,
      ].flatMap((userId) => displayNames.get(userId) ?? []);
    };
  }, [viewersByPuzzle, displayNames]);

  const matchesSearch = useMemo(() => {
    const searchKeys = deferredSearchString
      .split(" ")
      .filter((key) => key.length > 0);
    return searchKeys.length > 0
      ? compileForkPuzzleMatcher(allTags, searchKeys, {
          extraTerms: viewerNames,
          synonyms: tagSynonyms,
        })
      : undefined;
  }, [deferredSearchString, allTags, viewerNames, tagSynonyms]);

  // The locked filter only applies in hunts that allow locked puzzles
  const lockedFilter = allowUnlockablePuzzles ? lockedDisplayMode : "all";

  const list = useMemo(
    () =>
      buildPuzzleList({
        puzzles: allPuzzles,
        deletedPuzzles,
        tags: allTags,
        bookmarked,
        matchesSearch,
        displayMode,
        showSolved,
        lockedDisplayMode: lockedFilter,
        isOffsite,
        synonyms: tagSynonyms,
      }),
    [
      allPuzzles,
      deletedPuzzles,
      allTags,
      bookmarked,
      matchesSearch,
      displayMode,
      showSolved,
      lockedFilter,
      isOffsite,
      tagSynonyms,
    ],
  );

  const canExpandAllGroups =
    displayMode === "group" && anyCollapsed(list.sections, collapse);

  const showAddModalWithTags = useCallback((tagIds: string[]) => {
    if (addModalRef.current) {
      addModalRef.current.show({ tagIds });
    }
  }, []);
  const addPuzzleCallback =
    canUpdate && !operatorActionsHidden ? showAddModalWithTags : undefined;

  const navigate = useNavigate();

  // The bookmarklet on the More page opens this page with the title and URL
  // of the hunt page it was clicked on: go to the puzzle if it's already
  // known, otherwise offer to add it.
  const bookmarkletUrl = searchParams.get("url");
  const bookmarkletTitle = searchParams.get("title");
  // Read through a ref so that only a new bookmarklet visit runs the effect,
  // not every change to the puzzles
  const allPuzzlesRef = useRef(allPuzzles);
  useEffect(() => {
    allPuzzlesRef.current = allPuzzles;
  }, [allPuzzles]);
  useEffect(() => {
    if (!bookmarkletUrl) {
      return;
    }
    const existing = findPuzzleForUrl(allPuzzlesRef.current, bookmarkletUrl);
    if (existing) {
      void navigate(`/hunts/${huntId}/puzzles/${existing._id}`, {
        replace: true,
      });
      return;
    }
    // Only operators have the add form; for anyone else the list just loads
    if (addModalRef.current) {
      addModalRef.current.reset();
      addModalRef.current.show({
        title: bookmarkletTitle ?? "",
        url: bookmarkletUrl,
      });
    }
    setSearchParams(
      (prev) => {
        const u = new URLSearchParams(prev);
        u.delete("url");
        u.delete("title");
        return u;
      },
      { replace: true },
    );
  }, [bookmarkletTitle, bookmarkletUrl, huntId, navigate, setSearchParams]);

  const { t } = useTranslation();

  let listTitle;
  if (deferredSearchString.trim() !== "") {
    listTitle = t("puzzleList.searchResults", "Search results");
  } else if (showSolved) {
    listTitle = t("puzzleList.allPuzzles", "All puzzles");
  } else {
    listTitle = t("puzzleList.unsolvedPuzzles", "Unsolved puzzles");
  }

  return (
    <div>
      <PuzzleListControls
        huntId={huntId}
        tags={allTags}
        canUpdate={canUpdate}
        addModalRef={addModalRef}
        canDestroy={canDestroy}
        displayMode={displayMode}
        onDisplayModeChange={setDisplayMode}
        showSolved={showSolved}
        onShowSolvedChange={setShowSolved}
        allowUnlockablePuzzles={allowUnlockablePuzzles}
        lockedDisplayMode={lockedDisplayMode}
        onLockedDisplayModeChange={setLockedDisplayMode}
        viewersShown={viewersShown}
        onViewersShownChange={setViewersShown}
        operatorActionsHidden={operatorActionsHidden}
        onOperatorActionsHiddenChange={setOperatorActionsHidden}
        searchString={searchString}
        onSearchStringChange={setSearchString}
        singleMatch={list.singleMatch}
      />
      <div>
        {list.fellBackToSolved && (
          <Alert variant="info">
            {lockedFilter !== "all"
              ? t(
                  "puzzleList.maybeMatchWarningFiltered",
                  "No matches found with the current filters; showing every matching puzzle",
                )
              : t(
                  "puzzleList.maybeMatchWarning",
                  "No matches found in unsolved puzzles; showing matches from solved puzzles",
                )}
          </Alert>
        )}
        <PuzzleListToolbar>
          <div>
            {displayMode === "group" && (
              <Button
                variant="secondary"
                size="sm"
                disabled={!canExpandAllGroups}
                onClick={collapse.expandAll}
              >
                <FontAwesomeIcon icon={faCaretDown} />{" "}
                {t("common.expandAll", "Expand all")}
              </Button>
            )}
          </div>
          <div>
            {t(
              "puzzleList.filteredPuzzleCountMessage",
              "Showing {{retainedCount}} of {{allPuzzlesCount}} items",
              {
                retainedCount: list.shownCount,
                allPuzzlesCount: list.totalCount,
              },
            )}
          </div>
          <div>
            <Trans
              i18nKey="puzzleList.legend"
              defaults="<group /> = group; <metaFor /> = meta for; <where /> = where"
              t={t}
              components={{
                group: <FontAwesomeIcon icon={TAG_KIND_ICONS.group} />,
                metaFor: <FontAwesomeIcon icon={TAG_KIND_ICONS.metaFor} />,
                where: <FontAwesomeIcon icon={TAG_KIND_ICONS.location} />,
              }}
            />
          </div>
        </PuzzleListToolbar>
        {list.sections.map((section) => (
          <Fragment key={section.key}>
            <PuzzleSection
              section={section}
              collapse={collapse}
              bookmarked={bookmarked}
              allTags={allTags}
              canUpdate={canUpdate}
              canDestroy={canDestroy}
              addPuzzleCallback={addPuzzleCallback}
              showViewers={viewersShown}
              viewers={viewersByPuzzle}
            />
            {section.kind === "bookmarked" && (
              <ListHeading>{listTitle}</ListHeading>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
};

const PuzzleListPage = () => {
  const huntId = useParams<"huntId">().huntId!;
  const { t } = useTranslation();

  useBreadcrumb({
    title: t("puzzleList.breadcrumbTitle", "Puzzles"),
    path: `/hunts/${huntId}/puzzles`,
  });

  // Assertion is safe because hunt is already subscribed and checked by HuntApp
  const hunt = useTracker(() => Hunts.findOne(huntId)!, [huntId]);
  const { canUpdate, canDestroy, admin } = useTracker(() => {
    const user = Meteor.user();
    return {
      canUpdate: userHasPermissionForAction(user, hunt, "editPuzzles"),
      canDestroy: userHasPermissionForAction(user, hunt, "deletePuzzles"),
      admin: isAdmin(user),
    };
  }, [hunt]);

  // The hunt's puzzles and tags come from HuntApp's subscription. Admins also
  // see deleted puzzles, which that leaves out, so they subscribe again here.
  const huntPuzzlesLoading = useContext(HuntPuzzlesLoadingContext);
  const deletedPuzzlesLoading = useTypedSubscribe(
    admin ? puzzlesForPuzzleList : undefined,
    { huntId, includeDeleted: true },
  );
  const loading = huntPuzzlesLoading || deletedPuzzlesLoading();

  // Don't bother including these in loading - it's ok if they trickle in
  useTypedSubscribe(puzzleActivityForHunt, { huntId });
  useTypedSubscribe(puzzleInterestsForHunt, { huntId });
  const huntHasWhiteboard = useHuntHasWhiteboard(huntId);

  return loading ? (
    <span>{t("common.loading", "loading")}...</span>
  ) : (
    <div>
      <HuntNavWrapper>
        <HuntNav />
      </HuntNavWrapper>

      <HuntHasWhiteboardContext value={huntHasWhiteboard}>
        <PuzzleListView
          huntId={huntId}
          canUpdate={canUpdate}
          canDestroy={canDestroy}
          showDeleted={admin}
        />
      </HuntHasWhiteboardContext>
    </div>
  );
};

export default PuzzleListPage;
