import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import type React from "react";
import { useCallback, useId, useMemo, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Col from "react-bootstrap/Col";
import type { FormControlProps } from "react-bootstrap/FormControl";
import FormControl from "react-bootstrap/FormControl";
import FormGroup from "react-bootstrap/FormGroup";
import FormLabel from "react-bootstrap/FormLabel";
import Row from "react-bootstrap/Row";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import styled from "styled-components";
import Hunts from "../../lib/models/Hunts";
import { userHasPermissionForAction } from "../../lib/permission_stubs";
import addHuntUser from "../../methods/addHuntUser";
import bulkAddHuntUsers from "../../methods/bulkAddHuntUsers";
import { useBreadcrumb } from "../hooks/breadcrumb";
import usePendingInvitees from "../hooks/usePendingInvitees";
import InvitedUserList from "./InvitedUserList";

const BulkError = styled.p`
  white-space: pre-wrap;
`;

const UserInvitePage = () => {
  const { t } = useTranslation();

  const huntId = useParams<"huntId">().huntId!;
  const navigate = useNavigate();
  useBreadcrumb({
    title: t("invite.breadcrumbTitle", "Invite"),
    path: `/hunts/${huntId}/hunters/invite`,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<Meteor.Error | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [bulkEmails, setBulkEmails] = useState("");
  const [bulkError, setBulkError] = useState<Meteor.Error | undefined>(
    undefined,
  );

  // Single and bulk invites each have their own permission. The page is
  // reachable by URL even when the Invite button is hidden.
  const { canDirectInvite, canBulkInvite } = useTracker(() => {
    const user = Meteor.user();
    const hunt = Hunts.findOne(huntId);
    return {
      canDirectInvite: userHasPermissionForAction(user, hunt, "inviteUsers"),
      canBulkInvite: userHasPermissionForAction(user, hunt, "bulkInviteUsers"),
    };
  }, [huntId]);

  const onEmailChanged: NonNullable<FormControlProps["onChange"]> = useCallback(
    (e) => {
      setEmail(e.currentTarget.value);
    },
    [],
  );

  const onBulkEmailsChanged: NonNullable<FormControlProps["onChange"]> =
    useCallback((e) => {
      setBulkEmails(e.currentTarget.value);
    }, []);

  const onSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      setSubmitting(true);
      addHuntUser.call({ huntId, email }, (inviteError?) => {
        setSubmitting(false);
        if (inviteError) {
          setError(inviteError);
        } else {
          void navigate(`/hunts/${huntId}`);
        }
      });
    },
    [huntId, email, navigate],
  );

  const onBulkSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      setSubmitting(true);
      setBulkError(undefined);
      const emails = bulkEmails
        .trim()
        .split("\n")
        .map((addr) => addr.trim());
      bulkAddHuntUsers.call({ huntId, emails }, (bulkInviteError) => {
        setSubmitting(false);
        if (bulkInviteError) {
          setBulkError(bulkInviteError);
        } else {
          setBulkEmails("");
        }
      });
    },
    [huntId, bulkEmails],
  );

  const idPrefix = useId();

  // Only admins see pending invitations; everyone else just sees no list.
  const {
    canView: canSeeInvitees,
    loading: inviteesLoading,
    invitees,
  } = usePendingInvitees({ huntId });

  const pendingInvitations = useMemo(() => {
    if (!canSeeInvitees || inviteesLoading) {
      return undefined;
    }
    return (
      <div>
        <h2>{t("invite.pendingInvitations", "Pending invitations")}</h2>
        {invitees.length > 0 ? (
          <InvitedUserList users={invitees} />
        ) : (
          <p>{t("invite.noPendingInvitations", "No pending invitations.")}</p>
        )}
      </div>
    );
  }, [canSeeInvitees, inviteesLoading, invitees, t]);

  const bulkInvite = useMemo(() => {
    return canBulkInvite ? (
      <div>
        <h2>{t("invite.bulkInvite", "Bulk invite")}</h2>

        {bulkError ? (
          <Alert variant="danger">
            <BulkError>{bulkError.reason}</BulkError>
          </Alert>
        ) : undefined}

        <form onSubmit={onBulkSubmit} className="form-horizontal">
          <FormGroup className="mb-3" controlId={`${idPrefix}-invite-bulk`}>
            <FormLabel>
              {t("invite.bulkInstruction", "Email addresses (one per line)")}
            </FormLabel>
            <FormControl
              as="textarea"
              rows={10}
              value={bulkEmails}
              onChange={onBulkEmailsChanged}
            />
          </FormGroup>

          <FormGroup className="mb-3">
            <Button type="submit" variant="primary" disabled={submitting}>
              {t("invite.sendBulkInvites", "Send bulk invites")}
            </Button>
          </FormGroup>
        </form>
      </div>
    ) : undefined;
  }, [
    idPrefix,
    canBulkInvite,
    submitting,
    bulkEmails,
    bulkError,
    onBulkSubmit,
    onBulkEmailsChanged,
    t,
  ]);

  return (
    <div>
      <h1>{t("invite.title", "Send an invite")}</h1>

      <p>
        {t(
          "invite.instruction",
          `Invite someone to join this hunt. They'll get an email with
          instructions (even if they already have a Jolly Roger account)`,
        )}
      </p>

      <Row>
        <Col md={8}>
          {canDirectInvite || canBulkInvite ? (
            <>
              {canDirectInvite && error ? (
                <Alert variant="danger">
                  <p>{error.reason}</p>
                </Alert>
              ) : undefined}

              {canDirectInvite && (
                <form onSubmit={onSubmit} className="form-horizontal">
                  <FormGroup
                    as={Row}
                    className="mb-3"
                    controlId={`${idPrefix}-email`}
                  >
                    <FormLabel column md={3}>
                      {t("common.email", "Email address")}
                    </FormLabel>
                    <Col md={9}>
                      <FormControl
                        type="email"
                        value={email}
                        onChange={onEmailChanged}
                        disabled={submitting}
                      />
                    </Col>
                  </FormGroup>

                  <FormGroup className="mb-3">
                    <Col md={{ offset: 3, span: 9 }}>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={submitting}
                      >
                        {t("invite.sendInvite", "Send invite")}
                      </Button>
                    </Col>
                  </FormGroup>
                </form>
              )}

              {bulkInvite}
            </>
          ) : (
            <Alert variant="warning">
              {t(
                "invite.notAllowed",
                "You can't invite people to this hunt. Ask a hunt owner or an admin.",
              )}
            </Alert>
          )}

          {pendingInvitations}
        </Col>
      </Row>
    </div>
  );
};

export default UserInvitePage;
