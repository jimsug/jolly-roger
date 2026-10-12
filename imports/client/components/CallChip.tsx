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
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import Popover from "react-bootstrap/Popover";
import Tooltip from "react-bootstrap/Tooltip";
import { useTranslation } from "react-i18next";
import styled, { css } from "styled-components";
import type { BrowserCallPerson } from "../browserCall";
import useBrowserCall from "../hooks/useBrowserCall";
import Avatar from "./Avatar";
import { mediaBreakpointDown } from "./styling/responsive";

const Chip = styled.section`
  display: inline-flex;
  align-items: center;
  align-self: center;
  gap: 6px;
  height: 32px;
  margin: 0 8px;
  padding: 0 4px;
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

// The call this browser is in, in the navbar of every tab: a pill naming
// the puzzle on hover, with mute, leave and a popover listing the people,
// plus deafen in development as on the call panel. A mirror says the call is in another tab and offers
// to bring the user to it. The owning tab's own puzzle page hides it while
// the full panel is there in the chat sidebar.
const CallChip = () => {
  const { call, setMuted, setDeafened, leave, goToCall, findMe } =
    useBrowserCall();
  const { t } = useTranslation();
  const id = useId();
  const popoverId = `${id}-call`;
  const tooltipId = `${id}-call-where`;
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
  const muteLabel = state.muted
    ? t("audio.unmute", "Unmute")
    : t("audio.muteSelf", "Mute");
  const deafenLabel = state.deafened
    ? t("audio.undeafen", "Undeafen")
    : t("audio.deafenSelf", "Deafen");

  return (
    <OverlayTrigger
      placement="bottom"
      overlay={
        <Tooltip id={tooltipId}>
          {puzzleTitle}
          {!call.isOwner && (
            <>
              <br />
              {t("callChip.inAnotherTab", "In another tab")}
            </>
          )}
        </Tooltip>
      }
    >
      <Chip
        aria-label={
          call.isOwner
            ? t("callChip.labelFor", "Call controls for {{title}}", {
                title: puzzleTitle,
              })
            : t(
                "callChip.labelForElsewhere",
                "Call controls for {{title}}, in another tab",
                { title: puzzleTitle },
              )
        }
      >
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
          variant="danger"
          size="sm"
          onClick={onLeave}
          aria-label={t("audio.leave", "Leave call")}
          title={t("audio.leave", "Leave call")}
        >
          <FontAwesomeIcon icon={faPhoneSlash} />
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
                  <PersonRow
                    key={person.userId + (person.isSelf ? "-self" : "")}
                  >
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
    </OverlayTrigger>
  );
};

export default CallChip;
