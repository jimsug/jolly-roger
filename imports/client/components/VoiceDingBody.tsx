import { Trans, useTranslation } from "react-i18next";
import styled from "styled-components";
import type { ChatNotificationType } from "../../lib/models/ChatNotifications";
import nodeIsText from "../../lib/nodeIsText";

const Snippet = styled.blockquote`
  margin: 0.25rem 0 0;
  font-style: italic;
`;

const Caveat = styled.div`
  font-size: 0.8em;
  opacity: 0.7;
`;

// The words around a dingword someone said in a puzzle's call, as their
// device transcribed them (docs/voice-dingwords.md)
export function voiceDingSnippet(cn: Pick<ChatNotificationType, "content">) {
  return cn.content.children
    .filter(nodeIsText)
    .map((node) => node.text)
    .join(" ");
}

const VoiceDingBody = ({
  cn,
  displayNames,
}: {
  cn: ChatNotificationType;
  displayNames: Map<string, string>;
}) => {
  const { t } = useTranslation();
  const speaker =
    displayNames.get(cn.sender) ?? t("notification.voice.someone", "Someone");
  const words = (cn.dingwords ?? []).join(", ");
  return (
    <div>
      <Trans
        i18nKey="notification.voice.said"
        t={t}
        defaults="<strong>{{speaker}}</strong> said “{{words}}” in the call:"
        values={{ speaker, words }}
        components={{ strong: <strong /> }}
      />
      <Snippet>{voiceDingSnippet(cn)}</Snippet>
      <Caveat>
        {t(
          "notification.voice.caveat",
          "Transcribed automatically, so it may be wrong",
        )}
      </Caveat>
    </div>
  );
};

export default VoiceDingBody;
