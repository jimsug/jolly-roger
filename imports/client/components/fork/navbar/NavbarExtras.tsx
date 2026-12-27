import { useTracker } from "meteor/react-meteor-data";
import { faHouse } from "@fortawesome/free-solid-svg-icons/faHouse";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useMemo } from "react";
import Dropdown from "react-bootstrap/Dropdown";
import DropdownHeader from "react-bootstrap/DropdownHeader";
import DropdownItem from "react-bootstrap/DropdownItem";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { userMayWritePuzzlesForHunt } from "../../../../lib/fork/permissions";
import Hunts from "../../../../lib/models/Hunts";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import {
  UnlinkedServicesBadge,
  UnlinkedServicesDot,
  useUnlinkedServices,
} from "../../LinkAccountsNudge";
import OperatorModeMenuItem from "../../OperatorModeMenuItem";

// The fork's additions to App's navbar, each in its own slot there.

// Call controls, in every tab
export { default as CallChip } from "../../CallChip";

// The red count after the username while Google or Discord is unlinked
export const UserMenuBadge = () => {
  const unlinked = useUnlinkedServices();
  return (
    <>
      {" "}
      <UnlinkedServicesBadge missing={unlinked} />
    </>
  );
};

// The dot by "My profile" for the same reason
export const ProfileMenuDot = () => {
  const unlinked = useUnlinkedServices();
  return unlinked.length > 0 ? <UnlinkedServicesDot /> : null;
};

export const PuzzleHistoryMenuItem = () => {
  const { t } = useTranslation();
  return (
    <DropdownItem as={Link} to="/history" eventKey="5">
      {t("navigation.myPuzzleHistory", "My puzzle history")}
    </DropdownItem>
  );
};

// The Solver/Deputy switch for the hunt you're in, for those who can use it
export const OperatorMenuItems = ({ huntId }: { huntId: string }) => {
  const hunt = useTracker(
    () => (huntId ? Hunts.findOne(huntId) : undefined),
    [huntId],
  );
  const user = useMeteorUser();
  const canSwitchOperatorMode = useTracker(
    () => userMayWritePuzzlesForHunt(user, hunt),
    [user, hunt],
  );
  if (!huntId || !canSwitchOperatorMode) {
    return null;
  }
  return (
    <>
      <Dropdown.Divider />
      <DropdownHeader>{hunt?.name}</DropdownHeader>
      <OperatorModeMenuItem huntId={huntId} />
    </>
  );
};

// The hunt list's crumb as a house, named for tooltips and screen readers
const HomeCrumbTitle = () => {
  const { t } = useTranslation();
  const label = t("huntList.breadcrumbHoverText", "List of hunts");
  return (
    <span title={label}>
      <FontAwesomeIcon icon={faHouse} />
      <span className="visually-hidden">{label}</span>
    </span>
  );
};

// Shows the breadcrumbs with the fork's titles where it has its own
export const useForkCrumbs = <T extends { path: string; title: string }>(
  crumbs: T[],
) =>
  useMemo(
    () =>
      crumbs.map((crumb) =>
        crumb.path === "/hunts"
          ? { ...crumb, title: <HomeCrumbTitle /> }
          : crumb,
      ),
    [crumbs],
  );
