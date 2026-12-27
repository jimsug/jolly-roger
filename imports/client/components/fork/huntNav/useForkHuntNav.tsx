import { useTracker } from "meteor/react-meteor-data";
import { faBullhorn } from "@fortawesome/free-solid-svg-icons/faBullhorn";
import { faDiagramProject } from "@fortawesome/free-solid-svg-icons/faDiagramProject";
import { faDisplay } from "@fortawesome/free-solid-svg-icons/faDisplay";
import { faEllipsisH } from "@fortawesome/free-solid-svg-icons/faEllipsisH";
import { faExternalLinkAlt } from "@fortawesome/free-solid-svg-icons/faExternalLinkAlt";
import { faMap } from "@fortawesome/free-solid-svg-icons/faMap";
import { faNoteSticky } from "@fortawesome/free-solid-svg-icons/faNoteSticky";
import { faTags } from "@fortawesome/free-solid-svg-icons/faTags";
import { faUsers } from "@fortawesome/free-solid-svg-icons/faUsers";
import type { FontAwesomeIconProps } from "@fortawesome/react-fontawesome";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { NavLinkProps } from "react-router";
import Flags from "../../../../Flags";
import Documents from "../../../../lib/models/Documents";
import type { HuntType } from "../../../../lib/models/Hunts";
import Settings from "../../../../lib/models/Settings";
import { userHasPermissionForAction } from "../../../../lib/permission_stubs";
import boardForHunt from "../../../../lib/publications/boardForHunt";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import useTypedSubscribe from "../../../hooks/useTypedSubscribe";

// HuntNav's own pieces, handed over by HuntNav (import/no-cycle)
export type HuntNavUi = {
  JRLinkList: ComponentType<{ children?: ReactNode }>;
  StyledPuzzleListLinkAnchor: ComponentType<NavLinkProps>;
  HuntLinkAnchor: ComponentType<NavLinkProps>;
  StyledPuzzleListLinkLabel: ComponentType<ComponentProps<"span">>;
  MenuIcon: ComponentType<FontAwesomeIconProps>;
};

// The fork's hunt nav bar, which HuntNav shows in place of its own: a board
// and (for operators) notes link, the hunt's custom link, the archive URL in
// place of the homepage once there is one, and a More page that holds the
// guess queue and firehose links. Tags are for operators only.
const useForkHuntNav = (
  huntId: string,
  hunt: HuntType | undefined,
  ui: HuntNavUi,
): ReactNode => {
  const {
    JRLinkList,
    StyledPuzzleListLinkAnchor,
    HuntLinkAnchor,
    StyledPuzzleListLinkLabel,
    MenuIcon,
  } = ui;
  const { t } = useTranslation();
  const canUpdate = userHasPermissionForAction(
    useMeteorUser(),
    hunt,
    "editPuzzles",
  );
  useTypedSubscribe(boardForHunt, { huntId });
  // Members see the link once the hunt has a board; operators also see it
  // before then, so they can create one.
  const showBoard = useTracker(
    () =>
      !Flags.active("disable.board") &&
      (!!Documents.findOne({
        hunt: huntId,
        provider: "board",
        puzzle: { $exists: false },
      }) ||
        (canUpdate && !!Settings.findOne({ name: "board.service" }))),
    [canUpdate, huntId],
  );
  const notesDisabled = useTracker(
    () => Flags.active("disable.puzzle_notes"),
    [],
  );

  if (!huntId || !hunt) {
    return undefined;
  }

  // Once a hunt is archived its site often moves, so prefer the archive URL
  const huntUrl = hunt.archivedHuntUrl ?? hunt.homepageUrl;
  const huntLink = huntUrl && (
    <HuntLinkAnchor
      to={huntUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={
        hunt.archivedHuntUrl
          ? t("navigation.huntArchiveLinkTitle", "Open the hunt archive")
          : t("navigation.huntLinkTitle", "Open the hunt homepage")
      }
    >
      <MenuIcon icon={faMap} />
      <StyledPuzzleListLinkLabel>
        {t("navigation.huntLinkText", "Hunt")}
      </StyledPuzzleListLinkLabel>
    </HuntLinkAnchor>
  );
  // A hunt can add one link of its own, shown embedded in Jolly Roger or
  // opened in a new tab.
  let customLink = null;
  if (hunt.customLinkName && hunt.customLinkUrl) {
    customLink = hunt.customLinkEmbed ? (
      <StyledPuzzleListLinkAnchor
        to={`/hunts/${huntId}/custom-link`}
        title={hunt.customLinkName}
      >
        <MenuIcon icon={faDisplay} />
        <StyledPuzzleListLinkLabel>
          {hunt.customLinkName}
        </StyledPuzzleListLinkLabel>
      </StyledPuzzleListLinkAnchor>
    ) : (
      <StyledPuzzleListLinkAnchor
        to={hunt.customLinkUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={hunt.customLinkName}
      >
        <MenuIcon icon={faExternalLinkAlt} />
        <StyledPuzzleListLinkLabel>
          {hunt.customLinkName}
        </StyledPuzzleListLinkLabel>
      </StyledPuzzleListLinkAnchor>
    );
  }

  return (
    <JRLinkList>
      <StyledPuzzleListLinkAnchor
        to={`/hunts/${huntId}/announcements`}
        title={t("announcements.navTitle", "Announcements")}
      >
        <MenuIcon icon={faBullhorn} />
        <StyledPuzzleListLinkLabel>
          {t("announcements.navTitle", "Announcements")}
        </StyledPuzzleListLinkLabel>
      </StyledPuzzleListLinkAnchor>
      {customLink}

      <StyledPuzzleListLinkAnchor
        to={`/hunts/${huntId}/hunters`}
        title={t("hunterList.navTitle", "Hunters")}
      >
        <MenuIcon icon={faUsers} />
        <StyledPuzzleListLinkLabel>
          {t("hunterList.navTitle", "Hunters")}
        </StyledPuzzleListLinkLabel>
      </StyledPuzzleListLinkAnchor>

      {showBoard && (
        <StyledPuzzleListLinkAnchor
          to={`/hunts/${huntId}/board`}
          title={t("board.title", "Board")}
        >
          <MenuIcon icon={faDiagramProject} />
          <StyledPuzzleListLinkLabel>
            {t("board.title", "Board")}
          </StyledPuzzleListLinkLabel>
        </StyledPuzzleListLinkAnchor>
      )}

      {/* Notes and the tag manager are operator tools. The guess queue and
          firehose are linked from the More page instead of the bar. */}
      {canUpdate && !notesDisabled && (
        <StyledPuzzleListLinkAnchor
          to={`/hunts/${huntId}/notes`}
          title={t("notes.navTitle", "Notes")}
        >
          <MenuIcon icon={faNoteSticky} />
          <StyledPuzzleListLinkLabel>
            {t("notes.navTitle", "Notes")}
          </StyledPuzzleListLinkLabel>
        </StyledPuzzleListLinkAnchor>
      )}
      {canUpdate && (
        <StyledPuzzleListLinkAnchor
          to={`/hunts/${huntId}/tags`}
          title={t("tags.navTitle", "Tags")}
        >
          <MenuIcon icon={faTags} />
          <StyledPuzzleListLinkLabel>
            {t("tags.navTitle", "Tags")}
          </StyledPuzzleListLinkLabel>
        </StyledPuzzleListLinkAnchor>
      )}
      {huntLink}

      <StyledPuzzleListLinkAnchor
        to={`/hunts/${huntId}/more`}
        title={t("more.navTitle", "More")}
      >
        <MenuIcon icon={faEllipsisH} />
        <StyledPuzzleListLinkLabel>
          {t("more.navTitle", "More")}
        </StyledPuzzleListLinkLabel>
      </StyledPuzzleListLinkAnchor>
    </JRLinkList>
  );
};

export default useForkHuntNav;
