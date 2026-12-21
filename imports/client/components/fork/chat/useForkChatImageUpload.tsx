import type React from "react";
import { useCallback, useState } from "react";
import Modal from "react-bootstrap/Modal";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import useChatImageUpload from "../../../hooks/useChatImageUpload";
import type { ChatImageUploadFailure } from "../../../uploadChatImage";
import { chatImageFailureReason } from "../../../uploadChatImage";
import type { FancyEditorHandle } from "../../FancyEditor";

// Upstream's chat image upload, shaped as upstream's hook is, on the fork's
// uploader: images in other formats are converted to PNG first, and a
// conversion or size failure says why.
export default function useForkChatImageUpload({
  puzzleId,
  fancyEditorRef,
}: {
  puzzleId: string;
  fancyEditorRef: React.RefObject<FancyEditorHandle | null>;
}) {
  const { t } = useTranslation();
  const [uploadImageError, setUploadImageError] = useState<string>();
  const clearUploadImageError = useCallback(
    () => setUploadImageError(undefined),
    [],
  );

  const onUploadFailed = useCallback(
    (failure: ChatImageUploadFailure) => {
      if (failure.stage === "convert" || failure.stage === "tooBig") {
        setUploadImageError(chatImageFailureReason(failure, t));
      } else if (failure.stage === "request") {
        setUploadImageError(
          failure.error?.message ??
            "S3 presignedPost creation failed, check server settings to ensure S3 image bucket is configured correctly.",
        );
      } else {
        setUploadImageError(
          `S3 upload failed: ${(failure.error as Error).message}`,
        );
      }
    },
    [t],
  );
  const uploadImageFile = useChatImageUpload(
    puzzleId,
    fancyEditorRef,
    onUploadFailed,
  );

  const renderUploadErrorModal = useCallback(() => {
    if (!uploadImageError) {
      return null;
    }
    return createPortal(
      <Modal show onHide={clearUploadImageError}>
        <Modal.Header closeButton>Error uploading image to chat</Modal.Header>
        <Modal.Body>
          <p>
            Something went wrong while uploading images to the chat. Contact
            admin with the error message for help.
          </p>
          <p>Error message: {uploadImageError}</p>
        </Modal.Body>
      </Modal>,
      document.body,
    );
  }, [uploadImageError, clearUploadImageError]);

  return {
    uploadImageFile,
    uploadImageError,
    clearUploadImageError,
    setUploadImageError,
    renderUploadErrorModal,
  };
}
