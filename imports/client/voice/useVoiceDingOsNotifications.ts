import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import chatMessagePath from "../../lib/chatMessagePath";
import type { ChatNotificationType } from "../../lib/models/ChatNotifications";
import ChatNotifications from "../../lib/models/ChatNotifications";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Puzzles from "../../lib/models/Puzzles";
import { voiceDingSnippet } from "../components/VoiceDingBody";
import { useMeteorUserId } from "../hooks/useMeteorUser";

// Raises an OS notification for a new voice ding while the tab is hidden,
// if the user already allowed notifications (we never ask for this). A
// voice ding is for someone who isn't in the call, so likely isn't looking
// at the tab either. Each notification is tagged by puzzle and words, so
// several open tabs, or a ding updated with a newer snippet, replace one
// notification rather than stacking up.
export default function useVoiceDingOsNotifications() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const selfUserId = useMeteorUserId();

  useEffect(() => {
    const notify = (cn: ChatNotificationType) => {
      if (
        document.visibilityState !== "hidden" ||
        globalThis.Notification?.permission !== "granted" ||
        !MeteorUsers.findOne(selfUserId)?.voiceDingwords
      ) {
        return;
      }
      const speaker =
        MeteorUsers.findOne(cn.sender)?.displayName ??
        t("notification.voice.someone", "Someone");
      const words = (cn.dingwords ?? []).join(", ");
      const puzzle = Puzzles.findOne(cn.puzzle);
      let notification: Notification;
      try {
        notification = new Notification(
          t("notification.voice.osTitle", "{{speaker}} said “{{words}}”", {
            speaker,
            words,
            interpolation: { escapeValue: false },
          }),
          {
            body: `${puzzle?.title ?? ""}\n${voiceDingSnippet(cn)}`.trim(),
            tag: `voice:${cn.puzzle}:${words}`,
          },
        );
      } catch {
        // Chrome on Android only lets service workers show notifications
        return;
      }
      notification.addEventListener("click", () => {
        window.focus();
        void navigate(
          chatMessagePath({
            hunt: cn.hunt,
            puzzle: cn.puzzle,
            whiteboard: false,
          }),
        );
        notification.close();
      });
    };

    // The rows already there when this starts aren't new
    let starting = true;
    const handle = ChatNotifications.find({ reason: "voice" }).observe({
      added: (cn) => {
        if (!starting) notify(cn);
      },
      // A repeat from the same speaker updates the row
      changed: (cn) => notify(cn),
    });
    starting = false;
    return () => handle.stop();
  }, [navigate, t, selfUserId]);
}
