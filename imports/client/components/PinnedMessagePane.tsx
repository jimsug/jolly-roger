import type React from "react";
import styled from "styled-components";

const PinnedMessageDiv = styled.div`
  flex: none;
  max-height: 12em;
  overflow-y: auto;
  overflow-x: hidden;
  border-bottom: 4px double ${({ theme }) => theme.colors.border};
`;

// The most recently pinned message, kept in view above the history.
const PinnedMessagePane = ({
  messageId,
  children,
}: {
  // Undefined while nothing is pinned
  messageId: string | undefined;
  // The message, rendered as it is in the history
  children: React.ReactNode;
}) => {
  if (!messageId) {
    return null;
  }
  return <PinnedMessageDiv>{children}</PinnedMessageDiv>;
};

export default PinnedMessagePane;
