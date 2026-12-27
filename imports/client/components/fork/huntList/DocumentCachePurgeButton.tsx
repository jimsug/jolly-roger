import { useTracker } from "meteor/react-meteor-data";
import { faBroom } from "@fortawesome/free-solid-svg-icons/faBroom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type React from "react";
import { useCallback, useImperativeHandle, useRef, useState } from "react";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import { useTranslation } from "react-i18next";
import Flags from "../../../../Flags";
import type { HuntType } from "../../../../lib/models/Hunts";
import { userHasPermissionForAction } from "../../../../lib/permission_stubs";
import purgeHuntDocumentCache from "../../../../methods/purgeHuntDocumentCache";
import { useMeteorUser } from "../../../hooks/useMeteorUser";
import type { ModalFormHandle } from "../../ModalForm";
import ModalForm from "../../ModalForm";

type DocumentCachePurgeModalHandle = {
  show: () => void;
};

const DocumentCachePurgeModal = ({
  ref,
  hunt,
}: {
  ref: React.Ref<DocumentCachePurgeModalHandle>;
  hunt: HuntType;
}) => {
  const huntId = hunt._id;
  const formRef = useRef<ModalFormHandle>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const show = useCallback(() => {
    setError(undefined);
    formRef.current?.show();
  }, []);
  useImperativeHandle(ref, () => ({ show }), [show]);

  const onSubmit = useCallback(
    (callback: () => void) => {
      setSubmitting(true);
      setError(undefined);
      purgeHuntDocumentCache.call({ huntId }, (err) => {
        setSubmitting(false);
        if (err) {
          setError(err.message);
        } else {
          callback();
        }
      });
    },
    [huntId],
  );

  const { t } = useTranslation();
  return (
    <ModalForm
      ref={formRef}
      title={t(
        "huntList.purgeDocumentCache.confirm.title",
        "Purge document cache",
      )}
      submitLabel={t("huntList.purgeDocumentCache.confirm.submit", "Purge")}
      submitStyle="danger"
      submitting={submitting}
      onSubmit={onSubmit}
    >
      {t(
        "huntList.purgeDocumentCache.confirm.text",
        'Delete the cached Google documents for "{{huntName}}"? Documents already attached to puzzles are not affected. The cache refills itself while puzzles are being added or solved, so this is mostly useful once a hunt is over.',
        {
          huntName: hunt.name,
          // Rendered as a text node, so i18next's HTML escaping would only
          // show entities for a name with & or quotes. This goes once both
          // i18n inits switch escapeValue off.
          interpolation: { escapeValue: false },
        },
      )}
      {error && (
        <Alert variant="danger" className="mt-3">
          {error}
        </Alert>
      )}
    </ModalForm>
  );
};

// The hunt list's broom: purges a hunt's Drive document cache, for whoever may
// purge the hunt, while Google is enabled. Sits in the hunt's button group.
const DocumentCachePurgeButton = ({ hunt }: { hunt: HuntType }) => {
  const user = useMeteorUser();
  const canPurge = useTracker(
    () => userHasPermissionForAction(user, hunt, "purgeHunt"),
    [user, hunt],
  );
  const googleDisabled = useTracker(() => Flags.active("disable.google"), []);

  const purgeDocumentCacheModalRef =
    useRef<DocumentCachePurgeModalHandle>(null);

  const showPurgeDocumentCacheModal = useCallback(() => {
    if (purgeDocumentCacheModalRef.current) {
      purgeDocumentCacheModalRef.current.show();
    }
  }, []);

  const { t } = useTranslation();
  return (
    <>
      <DocumentCachePurgeModal ref={purgeDocumentCacheModalRef} hunt={hunt} />
      {canPurge && !googleDisabled ? (
        <Button
          onClick={showPurgeDocumentCacheModal}
          variant="outline-danger"
          title={`${t("huntList.purgeDocumentCache.title", "Purge document cache")}...`}
        >
          <FontAwesomeIcon icon={faBroom} />
        </Button>
      ) : undefined}
    </>
  );
};

export default DocumentCachePurgeButton;
