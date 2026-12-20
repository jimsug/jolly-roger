import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import React, { useCallback, useMemo } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import ButtonToolbar from "react-bootstrap/ButtonToolbar";
import Modal from "react-bootstrap/Modal";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Outlet, useNavigate, useParams } from "react-router";
import type { HuntType } from "../../lib/models/Hunts";
import Hunts from "../../lib/models/Hunts";
import { primaryEmail } from "../../lib/models/User";
import {
  userHasPermissionForAction,
  userMayUpdateHunt,
} from "../../lib/permission_stubs";
import huntForHuntApp from "../../lib/publications/huntForHuntApp";
import puzzlesForPuzzleList from "../../lib/publications/puzzlesForPuzzleList";
import tagSynonymsForHuntApp from "../../lib/publications/tagSynonymsForHuntApp";
import userStatusForHuntApp from "../../lib/publications/userStatusForHuntApp";
import acceptUserHuntTerms from "../../methods/acceptUserHuntTerms";
import addHuntUser from "../../methods/addHuntUser";
import undestroyHunt from "../../methods/undestroyHunt";
import { useBreadcrumb } from "../hooks/breadcrumb";
import useDocumentTitle from "../hooks/useDocumentTitle";
import useDocumentVisible from "../hooks/useDocumentVisible";
import useTypedSubscribe from "../hooks/useTypedSubscribe";
import HuntPuzzlesLoadingContext from "./HuntPuzzlesLoadingContext";
import Markdown from "./Markdown";

const HuntDeletedError = React.memo(
  ({ hunt, canUndestroy }: { hunt: HuntType; canUndestroy: boolean }) => {
    const undestroy = useCallback(() => {
      undestroyHunt.call({ huntId: hunt._id });
    }, [hunt._id]);

    const undestroyButton = useMemo(() => {
      if (canUndestroy) {
        return (
          <Button variant="primary" onClick={undestroy}>
            Undelete this hunt
          </Button>
        );
      }
      return null;
    }, [canUndestroy, undestroy]);

    const navigate = useNavigate();
    const goBack = useCallback(() => {
      void navigate(-1);
    }, [navigate]);

    return (
      <div>
        <Alert variant="danger">
          This hunt has been deleted, so there&apos;s nothing much to see here
          anymore.
        </Alert>

        <ButtonToolbar>
          <Button variant="light" onClick={goBack}>
            Whoops! Get me out of here
          </Button>
          {undestroyButton}
        </ButtonToolbar>
      </div>
    );
  },
);

const HuntMemberError = React.memo(
  ({ hunt, canJoin }: { hunt: HuntType; canJoin: boolean }) => {
    const { t } = useTranslation();

    const join = useCallback(() => {
      const user = Meteor.user();
      if (!user) {
        return;
      }
      const email = primaryEmail(user);
      if (!email) {
        return;
      }
      addHuntUser.call({ huntId: hunt._id, email });
    }, [hunt._id]);

    const joinButton = useMemo(() => {
      if (canJoin) {
        return (
          <Button variant="primary" onClick={join}>
            {t(
              "huntApp.joinWithAdminPermissions",
              "Use admin permissions to join",
            )}
          </Button>
        );
      }
      return null;
    }, [canJoin, join, t]);

    const navigate = useNavigate();
    const goBack = useCallback(() => {
      void navigate(-1);
    }, [navigate]);

    return (
      <div>
        <Alert variant="warning">
          You&apos;re not signed up for this hunt ({hunt.name}) yet.
        </Alert>

        <Markdown text={hunt.signupMessage ?? ""} />

        <ButtonToolbar>
          <Button variant="light" onClick={goBack}>
            Whoops! Get me out of here
          </Button>
          {joinButton}
        </ButtonToolbar>
      </div>
    );
  },
);

const HuntApp = React.memo(() => {
  const huntId = useParams<"huntId">().huntId!;

  const huntLoading = useTypedSubscribe(huntForHuntApp, { huntId });
  const loading = huntLoading();

  const hunt = useTracker(() => Hunts.findOneAllowingDeleted(huntId), [huntId]);
  const { member, canUndestroy, canJoin, mustAcceptTerms } = useTracker(() => {
    const user = Meteor.user();
    const termsAccepted = user?.huntTermsAcceptedAt?.[huntId] ?? false;
    return {
      member: user?.hunts?.includes(huntId) ?? false,
      canUndestroy: userMayUpdateHunt(user, hunt),
      canJoin: userHasPermissionForAction(user, hunt, "inviteUsers"),
      mustAcceptTerms: hunt?.termsOfUse && !termsAccepted,
    };
  }, [huntId, hunt]);

  const acceptTerms = useCallback(
    () => acceptUserHuntTerms.call({ huntId }),
    [huntId],
  );

  // Presence in the hunt: online while the tab is visible, away while it's
  // hidden, offline once we leave. This subscription is the only thing that
  // records it. It's made again with the new status when the tab is shown or
  // hidden, and stopping it (leaving the hunt, closing the tab, losing the
  // connection) marks this connection offline.
  const visible = useDocumentVisible();
  useTypedSubscribe(member ? userStatusForHuntApp : undefined, {
    hunt: huntId,
    status: visible ? "online" : "away",
  });

  // The server-wide tag synonym table, which tag chips, sorting and search
  // read tags through (see useTagSynonyms). Until it arrives they use the
  // built-in one.
  useTypedSubscribe(tagSynonymsForHuntApp);

  // The hunt's puzzles and tags (and the user's bookmarks), for the puzzle
  // list and every puzzle page. Held here so they stay up while the user moves
  // between puzzles, instead of each puzzle page publishing the whole hunt
  // again. Only for members of a hunt that isn't deleted, the people the
  // hunt's pages are shown to.
  const huntPuzzlesLoading = useTypedSubscribe(
    member && hunt && !hunt.deleted ? puzzlesForPuzzleList : undefined,
    { huntId, includeDeleted: false },
  );
  const puzzlesLoading = huntPuzzlesLoading();

  useBreadcrumb({
    title: loading || !hunt ? "loading..." : hunt.name,
    path: `/hunts/${huntId}`,
  });

  const title = hunt ? `${hunt.name} :: Jolly Roger` : "";

  useDocumentTitle(title);

  if (loading) {
    return <span>loading...</span>;
  }

  if (!hunt) {
    return <span>This hunt does not exist</span>;
  }

  if (hunt.deleted) {
    return <HuntDeletedError hunt={hunt} canUndestroy={canUndestroy} />;
  }

  if (!member) {
    return <HuntMemberError hunt={hunt} canJoin={canJoin} />;
  }

  let termsModal = null;
  if (mustAcceptTerms) {
    termsModal = createPortal(
      <Modal show size="lg">
        <Modal.Body>
          <Markdown text={hunt.termsOfUse!} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" onClick={acceptTerms}>
            Accept
          </Button>
        </Modal.Footer>
      </Modal>,
      document.body,
    );
  }

  return (
    <>
      {termsModal}
      <HuntPuzzlesLoadingContext value={puzzlesLoading}>
        <Outlet />
      </HuntPuzzlesLoadingContext>
    </>
  );
});

export default HuntApp;
