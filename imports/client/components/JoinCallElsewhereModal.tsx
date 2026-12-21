import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useTranslation } from "react-i18next";
import type { JoinElsewherePrompt } from "../hooks/fork/useBrowserCallOwner";

// One call per browser: a join here while another tab holds a call asks
// first, then hangs that one up over the channel and joins
const JoinCallElsewhereModal = ({
  prompt,
}: {
  prompt: JoinElsewherePrompt | undefined;
}) => {
  const { t } = useTranslation();
  return (
    <Modal show={prompt !== undefined} onHide={prompt?.cancel}>
      <Modal.Header closeButton>
        <Modal.Title>
          {t("audio.joinElsewhere.title", "Join this call?")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {t(
          "audio.joinElsewhere.body",
          "You're on the call for {{puzzle}} in another tab. Leave it and join this one?",
          {
            puzzle:
              prompt?.call.puzzleTitle ??
              t("callChip.thisPuzzle", "this puzzle"),
          },
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={prompt?.cancel}>
          {t("common.cancel", "Cancel")}
        </Button>
        <Button variant="primary" onClick={prompt?.confirm}>
          {t("audio.joinElsewhere.confirm", "Leave it and join")}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default JoinCallElsewhereModal;
