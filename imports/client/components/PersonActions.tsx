import { faDiagramProject } from "@fortawesome/free-solid-svg-icons/faDiagramProject";
import { faTable } from "@fortawesome/free-solid-svg-icons/faTable";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { MouseEvent, ReactNode } from "react";
import { useCallback, useContext, useRef, useState } from "react";
import Button from "react-bootstrap/Button";
import Overlay from "react-bootstrap/Overlay";
import Popover from "react-bootstrap/Popover";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { Side } from "./puzzleSides";
import { PuzzleSidesContext } from "./puzzleSides";

// Which side of a puzzle someone is on, in the top-left corner of their
// face, styled like the muted and deafened tiles in the other corners.
const SideTile = styled.span`
  position: absolute;
  top: 0;
  left: 0;
  width: 14px;
  height: 15px;
  font-size: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: white;
  color: ${({ theme }) => theme.colors.callStateIcon};
  border-bottom-right-radius: 6px;
  z-index: 1;
  pointer-events: none;
`;

export const SideBadge = ({ side }: { side: Side }) => (
  <SideTile aria-hidden>
    <FontAwesomeIcon icon={side === "board" ? faDiagramProject : faTable} />
  </SideTile>
);

// The tooltip's words for a side
export function useSideWords() {
  const { t } = useTranslation();
  return (side: Side) =>
    side === "board"
      ? t("chat.onBoard", "on the board")
      : t("chat.onSheet", "on the sheet");
}

// A face that opens its actions when clicked, rather than a bare one
const FaceButton = styled.button`
  all: unset;
  display: block;
  position: relative;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.text};
    outline-offset: 1px;
  }
`;

// The same, as a transparent button laid over a face rather than around it
const FaceOverlayButton = styled.button`
  all: unset;
  position: absolute;
  inset: 0;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.text};
    outline-offset: 1px;
  }
`;

export interface AudioActions {
  locallyMuted: boolean;
  onToggleLocalMute: () => void;
  // Absent once they're muted for everyone already
  onMuteForEveryone?: (e: MouseEvent) => void;
}

// What can be done about someone: their audio, if they're in the call with
// you, then going to where they are, on a puzzle with a board. The button
// that opens it and the popover, which closes once something is picked.
function usePersonActions({
  user,
  side,
  audio,
}: {
  user: string;
  side: Side | undefined;
  audio?: AudioActions;
}) {
  const { t } = useTranslation();
  const sides = useContext(PuzzleSidesContext);
  const target = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((was) => !was), []);

  const goTo = sides && side ? side : undefined;
  const there = goTo !== undefined && sides?.shown === goTo;
  const preload = useCallback(() => {
    if (sides && goTo && !there) sides.preload(goTo);
  }, [sides, goTo, there]);

  const pick = (action: (e: MouseEvent) => void) => (e: MouseEvent) => {
    setOpen(false);
    action(e);
  };

  const buttonProps = {
    ref: target,
    type: "button",
    onClick: toggle,
    onMouseEnter: preload,
    "aria-haspopup": "true",
    "aria-expanded": open,
  } as const;
  const popover = (
    <Overlay
      target={target}
      show={open}
      // Beside the face, clear of its tooltip below it
      placement="right"
      rootClose
      onHide={close}
    >
      {(props) => (
        <Popover {...props} id={`person-actions-${user}`}>
          <Popover.Body className="d-grid gap-1 p-2">
            {audio && (
              <>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  onClick={pick(audio.onToggleLocalMute)}
                >
                  {audio.locallyMuted
                    ? t("audio.peerMuteModal.unmuteForMe", "Unmute for me")
                    : t("audio.peerMuteModal.muteForMe", "Mute for me")}
                </Button>
                {audio.onMuteForEveryone && (
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={pick(audio.onMuteForEveryone)}
                  >
                    {t("audio.muteForEveryoneEllipsis", "Mute for everyone…")}
                  </Button>
                )}
              </>
            )}
            {audio && goTo && <hr className="my-1" />}
            {goTo && sides && (
              <Button
                size="sm"
                variant="outline-primary"
                disabled={there}
                onClick={pick(() => sides.goTo(user, goTo))}
              >
                {there
                  ? goTo === "board"
                    ? t("chat.bothOnBoard", "You're both on the board")
                    : t("chat.bothOnSheet", "You're both on the sheet")
                  : goTo === "board"
                    ? t("chat.goToBoard", "Go to the board")
                    : t("chat.goToSheet", "Go to the sheet")}
              </Button>
            )}
          </Popover.Body>
        </Popover>
      )}
    </Overlay>
  );

  return { hasActions: !!audio || !!goTo, buttonProps, popover };
}

// A person's face in the chat, which on a click offers what can be done
// about them. With nothing to offer it's just the face.
export const PersonActions = ({
  user,
  side,
  audio,
  children,
}: {
  user: string;
  side: Side | undefined;
  audio?: AudioActions;
  children: ReactNode;
}) => {
  const { hasActions, buttonProps, popover } = usePersonActions({
    user,
    side,
    audio,
  });
  if (!hasActions) return children;
  return (
    <>
      <FaceButton {...buttonProps}>{children}</FaceButton>
      {popover}
    </>
  );
};

// The same for a face whose markup stays as it is: a button laid over it,
// labelled with the person's name
export const PersonActionsOverlay = ({
  user,
  label,
  side,
  audio,
}: {
  user: string;
  label: string | undefined;
  side: Side | undefined;
  audio?: AudioActions;
}) => {
  const { hasActions, buttonProps, popover } = usePersonActions({
    user,
    side,
    audio,
  });
  if (!hasActions) return null;
  return (
    <>
      <FaceOverlayButton {...buttonProps} aria-label={label} />
      {popover}
    </>
  );
};
