import Col from "react-bootstrap/Col";
import Row from "react-bootstrap/Row";
import { useTranslation } from "react-i18next";
import usePendingInvitees from "../../../hooks/usePendingInvitees";
import InvitedUserList from "../../InvitedUserList";

// The hunt's pending invitations, below the invite forms. Only admins see
// them; everyone else just sees no list.
const PendingInvitations = ({ huntId }: { huntId: string }) => {
  const { t } = useTranslation();
  const {
    canView: canSeeInvitees,
    loading: inviteesLoading,
    invitees,
  } = usePendingInvitees({ huntId });

  if (!canSeeInvitees || inviteesLoading) {
    return null;
  }
  return (
    <Row>
      <Col md={8}>
        <h2>{t("invite.pendingInvitations", "Pending invitations")}</h2>
        {invitees.length > 0 ? (
          <InvitedUserList users={invitees} />
        ) : (
          <p>{t("invite.noPendingInvitations", "No pending invitations.")}</p>
        )}
      </Col>
    </Row>
  );
};

export default PendingInvitations;
