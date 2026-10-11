import { Meteor } from "meteor/meteor";
import { faCaretDown } from "@fortawesome/free-solid-svg-icons/faCaretDown";
import { faMicrophone } from "@fortawesome/free-solid-svg-icons/faMicrophone";
import { faMicrophoneSlash } from "@fortawesome/free-solid-svg-icons/faMicrophoneSlash";
import { faPhoneSlash } from "@fortawesome/free-solid-svg-icons/faPhoneSlash";
import { faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons/faUpRightFromSquare";
import { faVolumeMute } from "@fortawesome/free-solid-svg-icons/faVolumeMute";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { ComponentPropsWithRef, FC } from "react";
import { useCallback, useId, useRef, useState } from "react";
import Button from "react-bootstrap/Button";
import Overlay from "react-bootstrap/Overlay";
import Popover from "react-bootstrap/Popover";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import styled, { css, keyframes, useTheme } from "styled-components";
import type { BrowserCallPerson } from "../browserCall";
import useBrowserCall from "../hooks/useBrowserCall";
import Avatar from "./Avatar";
import AvatarStack from "./AvatarStack";
import { mediaBreakpointDown } from "./styling/responsive";

const Chip = styled.section`
  display: inline-flex;
  align-items: center;
  align-self: center;
  gap: 6px;
  height: 32px;
  margin: 0 8px;
  padding: 0 4px 0 10px;
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 16px;
  background-color: ${({ theme }) => theme.colors.background};
  color: ${({ theme }) => theme.colors.text};
  font-size: 14px;
  white-space: nowrap;

  ${mediaBreakpointDown(
    "sm",
    css`
      margin: 0 4px;
      padding-left: 8px;
    `,
  )}
`;

const pulse = keyframes`
  from {
    box-shadow: 0 0 0 0 currentcolor;
  }

  to {
    box-shadow: 0 0 0 5px transparent;
  }
`;

const LiveDot = styled.span`
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  color: ${({ theme }) => theme.colors.presence.online};
  background-color: currentcolor;

  @media (prefers-reduced-motion: no-preference) {
    animation: ${pulse} 2s ease-out infinite;
  }
`;

const PuzzleLink = styled(Link)`
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  color: inherit;

  ${mediaBreakpointDown(
    "sm",
    css`
      display: none;
    `,
  )}
`;

// A mirror says so beside the puzzle, where there's room
const Elsewhere = styled.span`
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;

  ${mediaBreakpointDown(
    "sm",
    css`
      display: none;
    `,
  )}
`;

// On a phone the navbar has no room for the row, so only the first avatar
// shows and the popover carries the rest. That avatar keeps the overlap
// margin meant for the one after it, which would tuck the mute button
// under it, so it loses it.
const Avatars = styled.span`
  display: inline-flex;
  line-height: 0;

  ${mediaBreakpointDown(
    "sm",
    css`
      & > * > *:first-child {
        margin-right: 0;
      }

      & > * > *:not(:first-child) {
        display: none;
      }
    `,
  )}
`;

const ChipButton: FC<ComponentPropsWithRef<typeof Button>> = styled(Button)`
  width: 28px;
  height: 28px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
`;

// Holds the popover right after the caret in the DOM, so tabbing on from
// the caret lands in it; as contents it takes no room of its own in the row
const PopoverHost = styled.span`
  display: contents;
`;

const PeopleList = styled.ul`
  list-style: none;
  margin: 0 0 8px;
  padding: 0;
  max-height: 160px;
  overflow-y: auto;
`;

const PersonRow = styled.li`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
`;

const PersonName = styled.span`
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PersonStatus = styled.span<{ $speaking: boolean }>`
  font-size: 12px;
  color: ${({ $speaking, theme }) =>
    $speaking ? theme.colors.presence.online : theme.colors.textSecondary};
`;

const Actions = styled.div`
  display: flex;
  gap: 8px;
`;

const ElsewhereNote = styled.div`
  margin-bottom: 8px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
`;

const GoToCall = styled.div`
  margin-top: 8px;
`;

const GoToCallNote = styled.p`
  margin: 8px 0 0;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
`;

const personStatus = (
  person: BrowserCallPerson,
  t: ReturnType<typeof useTranslation>["t"],
) => {
  if (person.deafened) {
    return t("callChip.status.deafened", "deafened");
  }
  if (person.muted) {
    return t("callChip.status.muted", "muted");
  }
  if (person.speaking) {
    return t("callChip.status.speaking", "speaking");
  }
  return "";
};

// The call this browser is in, in the navbar of every tab: a live dot, the
// puzzle, who's on the call (a ring on whoever's speaking), one-tap mute,
// and a popover with the people and leave, plus deafen in development as
// on the call panel. A mirror says the call is in another tab and offers
// to bring the user to it. The owning tab's own puzzle page hides it while
// the full panel is there in the chat sidebar.
const CallChip = () => {
  const { call, setMuted, setDeafened, leave, goToCall, findMe } =
    useBrowserCall();
  const { t } = useTranslation();
  const theme = useTheme();
  const id = useId();
  const popoverId = `${id}-call`;
  const headerId = `${id}-call-title`;
  const caretRef = useRef<HTMLButtonElement>(null);
  const popoverContainerRef = useRef<HTMLSpanElement>(null);
  const [showPopover, setShowPopover] = useState(false);
  const togglePopover = useCallback(() => {
    setShowPopover((current) => !current);
  }, []);
  const focusPopover = useCallback(() => {
    popoverContainerRef.current?.querySelector("button")?.focus();
  }, []);
  // Focus goes back to the caret unless the close already put it somewhere,
  // as a click on something else does
  const hidePopover = useCallback(() => {
    setShowPopover(false);
    const active = document.activeElement;
    if (
      !active ||
      active === document.body ||
      popoverContainerRef.current?.contains(active)
    ) {
      caretRef.current?.focus();
    }
  }, []);
  const onLeave = useCallback(() => {
    hidePopover();
    leave();
  }, [hidePopover, leave]);
  const onGoToCall = useCallback(() => {
    hidePopover();
    void goToCall();
  }, [hidePopover, goToCall]);

  if (!call || (call.isOwner && call.state.panelVisible)) {
    return null;
  }

  const { state } = call;
  const puzzleTitle =
    state.puzzleTitle ?? t("callChip.thisPuzzle", "this puzzle");
  const speaking = new Set(
    state.people.filter((person) => person.speaking).map((p) => p.userId),
  );
  const muteLabel = state.muted
    ? t("audio.unmute", "Unmute")
    : t("audio.muteSelf", "Mute");
  const deafenLabel = state.deafened
    ? t("audio.undeafen", "Undeafen")
    : t("audio.deafenSelf", "Deafen");

  return (
    <Chip aria-label={t("callChip.label", "Call controls")}>
      <LiveDot aria-hidden="true" />
      <PuzzleLink
        to={`/hunts/${state.huntId}/puzzles/${state.puzzleId}`}
        title={puzzleTitle}
      >
        {puzzleTitle}
      </PuzzleLink>
      {!call.isOwner && (
        <Elsewhere>{t("callChip.inAnotherTab", "In another tab")}</Elsewhere>
      )}
      <Avatars>
        <AvatarStack
          users={state.people.map((person) => ({
            _id: person.userId,
            displayName: person.displayName,
            discordAccount: person.discordAccount,
          }))}
          size={22}
          max={4}
          withTooltip={false}
          plain
          color={(userId) =>
            speaking.has(userId) ? theme.colors.presence.online : undefined
          }
        />
      </Avatars>
      <ChipButton
        variant={state.muted ? "secondary" : "light"}
        size="sm"
        onClick={() => setMuted(!state.muted)}
        aria-label={muteLabel}
        aria-pressed={state.muted}
        title={muteLabel}
      >
        <FontAwesomeIcon
          icon={state.muted ? faMicrophoneSlash : faMicrophone}
        />
      </ChipButton>
      <ChipButton
        ref={caretRef}
        variant="light"
        size="sm"
        onClick={togglePopover}
        aria-label={t("callChip.details", "Call details")}
        aria-haspopup="dialog"
        aria-expanded={showPopover}
        aria-controls={showPopover ? popoverId : undefined}
      >
        <FontAwesomeIcon icon={faCaretDown} />
      </ChipButton>
      <PopoverHost ref={popoverContainerRef} />
      <Overlay
        target={caretRef.current}
        container={popoverContainerRef}
        show={showPopover}
        placement="bottom-end"
        rootClose
        onHide={hidePopover}
        onEntered={focusPopover}
      >
        <Popover
          id={popoverId}
          // Popover's root is a div, so the role goes on as an attribute
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
          role="dialog"
          aria-labelledby={headerId}
        >
          <Popover.Header as="h3" id={headerId}>
            {puzzleTitle}
          </Popover.Header>
          <Popover.Body>
            {!call.isOwner && (
              <ElsewhereNote>
                {t("callChip.inAnotherTab", "In another tab")}
              </ElsewhereNote>
            )}
            <PeopleList>
              {state.people.map((person) => (
                <PersonRow key={person.userId + (person.isSelf ? "-self" : "")}>
                  <Avatar
                    _id={person.userId}
                    displayName={person.displayName}
                    discordAccount={person.discordAccount}
                    size={24}
                    isSelf={person.isSelf}
                    rounded
                  />
                  <PersonName>
                    {person.isSelf
                      ? t("callChip.you", "{{name}} (you)", {
                          name: person.displayName,
                        })
                      : person.displayName}
                  </PersonName>
                  <PersonStatus $speaking={person.speaking && !person.muted}>
                    {personStatus(person, t)}
                  </PersonStatus>
                </PersonRow>
              ))}
            </PeopleList>
            <Actions>
              {Meteor.isDevelopment && (
                <Button
                  variant={state.deafened ? "secondary" : "light"}
                  size="sm"
                  onClick={() => setDeafened(!state.deafened)}
                  aria-pressed={state.deafened}
                >
                  <FontAwesomeIcon icon={faVolumeMute} /> {deafenLabel}
                </Button>
              )}
              <Button variant="danger" size="sm" onClick={onLeave}>
                <FontAwesomeIcon icon={faPhoneSlash} />{" "}
                {t("audio.leave", "Leave call")}
              </Button>
            </Actions>
            {!call.isOwner && findMe === "available" && (
              <GoToCall>
                <Button
                  variant="outline-primary"
                  size="sm"
                  onClick={onGoToCall}
                >
                  <FontAwesomeIcon icon={faUpRightFromSquare} />{" "}
                  {t("callChip.goToCall", "Go to the call")}
                </Button>
              </GoToCall>
            )}
            {!call.isOwner && findMe === "denied" && (
              <GoToCallNote>
                {t(
                  "callChip.notificationsDenied",
                  "Going to the call needs notifications, which this site isn't allowed to show. Mute and leave still work from here.",
                )}
              </GoToCallNote>
            )}
          </Popover.Body>
        </Popover>
      </Overlay>
    </Chip>
  );
};

export default CallChip;
