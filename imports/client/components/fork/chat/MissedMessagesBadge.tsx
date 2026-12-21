import styled from "styled-components";
import { useForkPuzzlePageContext } from "../puzzlePage/ForkPuzzlePageContext";

const NotificationBadge = styled.span`
  position: absolute;
  top: -4px;
  right: -4px;
  background-color: ${({ theme }) => theme.colors.missedMessagesBadgeBackground};
  color: ${({ theme }) => theme.colors.chatBadgeText};
  border-radius: 4px;
  padding: 0 3px;
  font-size: 12px;
  line-height: 14px;
  min-width: 14px;
  text-align: center;
  font-weight: bold;
`;

// On the minimised chat's restore button: how many messages came in while it
// was minimised (see useMinimizedChatTicker)
const MissedMessagesBadge = () => {
  const missedMessages = useForkPuzzlePageContext()?.missedMessages ?? 0;
  if (missedMessages === 0) {
    return null;
  }
  return (
    <NotificationBadge>
      {missedMessages > 9 ? "9+" : missedMessages}
    </NotificationBadge>
  );
};

export default MissedMessagesBadge;
