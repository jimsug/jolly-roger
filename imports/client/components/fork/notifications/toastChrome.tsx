import { faCog } from "@fortawesome/free-solid-svg-icons/faCog";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { ReactNode } from "react";
import { useCallback } from "react";
import Alert from "react-bootstrap/Alert";
import Dropdown from "react-bootstrap/Dropdown";
import DropdownItem from "react-bootstrap/DropdownItem";
import DropdownMenu from "react-bootstrap/DropdownMenu";
import DropdownToggle from "react-bootstrap/DropdownToggle";
import Toast from "react-bootstrap/Toast";
import { useTranslation } from "react-i18next";
import styled, { css, useTheme } from "styled-components";
import AnnouncementToast from "../../AnnouncementToast";

// Pieces the fork's toasts share. The layout atoms copy NotificationCenter's
// own (which it keeps private), so these don't import from it.

export const ToastRow = styled.div`
  &:not(:last-child) {
    margin-bottom: 0.5rem;
  }
`;

export const ToastActionBar = styled.ul`
  display: flex;
  list-style-type: none;
  margin: 0;
  padding: 0;
  flex-flow: wrap row;
  gap: 0.5rem;

  &:not(:last-child) {
    margin-bottom: 0.5rem;
  }
`;

export const ToastActionItem = styled.li<{ $grow?: boolean }>`
  display: flex;
  flex-grow: ${(props) => (props.$grow ? 1 : 0)};
`;

export const ToastTimestamp = styled.small`
  text-align: end;
`;

// Long announcements and chat messages scroll inside the toast instead of
// pushing the rest of the stack off the screen.
const cappedToastBody = css`
  max-height: 22rem;
  overflow-y: auto;

  p:last-child {
    margin-bottom: 0;
  }
`;

export const CappedToastBody = styled(Toast.Body)`
  ${cappedToastBody}
`;

export const CappedAnnouncementToast = styled(AnnouncementToast)`
  .toast-body {
    ${cappedToastBody}
  }
`;

// The cog menu in a toast header holding the settings for that kind of
// notification.
export const ToastSettings = ({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const label = t("notification.settings", "Notification settings");

  return (
    <Dropdown className="ms-2">
      <DropdownToggle
        variant={theme.basicMode}
        size="sm"
        id={id}
        title={label}
        aria-label={label}
      >
        <FontAwesomeIcon icon={faCog} />
      </DropdownToggle>
      <DropdownMenu align="end">{children}</DropdownMenu>
    </Dropdown>
  );
};

// A line of help under a settings item, wrapped to the width of the menu.
export const SettingsItemHelp = styled.small`
  display: block;
  white-space: normal;
`;

// Why an action started from a toast failed, shown in that toast.
export const ToastActionError = ({ error }: { error: string | undefined }) =>
  error ? (
    <Alert variant="danger" transition={false}>
      {error}
    </Alert>
  ) : null;

// How many matched dingwords a toast offers to mute individually.
export const MAX_MUTE_ITEMS = 3;

export const MuteDingwordItem = ({
  word,
  disabled,
  onMute,
}: {
  word: string;
  disabled: boolean;
  onMute: (word: string) => void;
}) => {
  const { t } = useTranslation();
  const mute = useCallback(() => onMute(word), [onMute, word]);

  return (
    <DropdownItem disabled={disabled} onClick={mute}>
      {t(
        "notification.chat.muteWordForPuzzle",
        "Mute “{{word}}” for this puzzle",
        {
          word,
          // Plain text in the menu, so escaping only shows entities; drop once both i18n inits stop escaping
          interpolation: { escapeValue: false },
        },
      )}
    </DropdownItem>
  );
};
