import { css, keyframes } from "styled-components";
import { PULSE_MS } from "./useChatScrollExtras";

// Keyframes can't read the theme, so the message sets the colour it starts
// from
const pulse = keyframes`
  0% {
    background-color: var(--chat-message-pulse-color);
  }

  100% {
    background-color: transparent;
  }
`;

// The fork's look for a chat message row, laid over upstream's and keyed on
// the attributes useForkChatMessageExtras sets: a smaller font, a hover on
// every message, and pinned, replied-to and just-landed-on messages marked
export const forkChatMessageStyles = css`
  font-size: 0.8rem;

  &[data-jr-pinned] {
    background-color: ${({ theme }) => theme.colors.pinnedMessageBackground};
  }

  &[data-jr-reply-target] {
    background-color: ${({ theme }) => theme.colors.replyChatMessageBackground};
  }

  &:hover {
    background-color: ${({ theme }) => theme.colors.hoverChatMessageBackground};
  }

  &[data-jr-pulsing] {
    --chat-message-pulse-color: ${({ theme }) =>
      theme.colors.pulseChatMessageBackground};

    animation: ${pulse} ${PULSE_MS}ms ease-out;
  }
`;
