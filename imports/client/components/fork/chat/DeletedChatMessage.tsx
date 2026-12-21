import { useTranslation } from "react-i18next";
import styled from "styled-components";

const Deleted = styled.div`
  color: ${({ theme }) => theme.colors.textSecondary};
  font-style: italic;
`;

// What's left of a message its sender deleted, kept so replies to it keep
// their place.
const DeletedChatMessage = () => {
  const { t } = useTranslation();
  return <Deleted>{t("chat.deleted", "Message deleted")}</Deleted>;
};

export default DeletedChatMessage;
