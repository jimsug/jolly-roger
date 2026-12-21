import { useCallback, useState } from "react";
import DropdownItem from "react-bootstrap/DropdownItem";
import { useTranslation } from "react-i18next";
import bookmarkPuzzle from "../../../../methods/bookmarkPuzzle";
import { ToastActionError, ToastSettings } from "./toastChrome";

// The fork's additions to upstream's bookmark toast: a cog menu that
// unbookmarks the puzzle, and the error if that fails.
export const useForkBookmarkToast = (
  bookmarkNotificationId: string,
  puzzleId: string,
  dismiss: () => void,
) => {
  const { t } = useTranslation();

  const [unbookmarkError, setUnbookmarkError] = useState<string>();
  const unbookmark = useCallback(() => {
    setUnbookmarkError(undefined);
    bookmarkPuzzle.call({ puzzleId, bookmark: false }, (error) => {
      if (error) {
        setUnbookmarkError(error.message);
      } else {
        // The toast is about a bookmark that no longer exists
        dismiss();
      }
    });
  }, [puzzleId, dismiss]);

  return {
    settings: (
      <ToastSettings id={`bookmark-settings-${bookmarkNotificationId}`}>
        <DropdownItem onClick={unbookmark}>
          {t("notification.bookmark.unbookmark", "Unbookmark this puzzle")}
        </DropdownItem>
      </ToastSettings>
    ),
    error: <ToastActionError error={unbookmarkError} />,
  };
};
