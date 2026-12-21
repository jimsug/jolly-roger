import Alert from "react-bootstrap/Alert";
import Col from "react-bootstrap/Col";
import Row from "react-bootstrap/Row";
import { useTranslation } from "react-i18next";

// The page is reachable by URL even when the Invite button is hidden. Without
// the single-invite permission, upstream shows no heading, so this shows it,
// and says so when neither kind of invite is allowed.
const InviteNotice = ({ direct, bulk }: { direct: boolean; bulk: boolean }) => {
  const { t } = useTranslation();
  if (direct) {
    return null;
  }
  return (
    <>
      <h1>{t("invite.title", "Send an invite")}</h1>

      <p>
        {t(
          "invite.instruction",
          `Invite someone to join this hunt. They'll get an email with
          instructions (even if they already have a Jolly Roger account)`,
        )}
      </p>

      {bulk ? null : (
        <Row>
          <Col md={8}>
            <Alert variant="warning">
              {t(
                "invite.notAllowed",
                "You can't invite people to this hunt. Ask a hunt owner or an admin.",
              )}
            </Alert>
          </Col>
        </Row>
      )}
    </>
  );
};

export default InviteNotice;
