import Badge from "react-bootstrap/Badge";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import usePendingInvitees from "../../../hooks/usePendingInvitees";
import type { ProfileListExtras } from "./ProfileListExtras";

// The all-hunters heading, with a count of pending invitations linking to
// them. Only admins can see pending invitations, so only they get the count.
const AllHuntersTitle = () => {
  const { t } = useTranslation();
  const {
    canView: canSeeInvited,
    loading: invitedLoading,
    invitees,
  } = usePendingInvitees();
  return (
    <>
      {t("hunterList.title", "List of hunters")}
      {canSeeInvited && !invitedLoading && (
        <>
          {" "}
          <Badge as={Link} to="/users/invited" bg="info">
            {t("hunterList.invitedBadge", "Invited")}{" "}
            <Badge bg="secondary">{invitees.length}</Badge>
          </Badge>
        </>
      )}
    </>
  );
};

export const allHuntersListExtras: ProfileListExtras = {
  title: <AllHuntersTitle />,
};
