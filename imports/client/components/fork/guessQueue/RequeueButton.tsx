import { useId } from "react";
import type { ButtonProps } from "react-bootstrap/Button";
import Button from "react-bootstrap/Button";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";

// Upstream's "Return to queue" button with a tooltip saying what it does
// (the fork's label for it, "Re-queue", is in the locale overlay)
const RequeueButton = (props: Omit<ButtonProps, "as">) => {
  const { t } = useTranslation();
  const idPrefix = useId();

  const tooltip = (
    <Tooltip id={`${idPrefix}-requeue-tooltip`}>
      {t("guessQueue.returnToQueueTooltip", "Return this guess to the queue")}
    </Tooltip>
  );

  return (
    <OverlayTrigger placement="top" overlay={tooltip}>
      <Button {...props} />
    </OverlayTrigger>
  );
};

export default RequeueButton;
