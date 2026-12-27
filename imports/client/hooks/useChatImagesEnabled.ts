import { useTracker } from "meteor/react-meteor-data";
import enabledChatImage from "../../lib/publications/enabledChatImage";
import EnabledChatImage from "../EnabledChatImage";
import useTypedSubscribe from "./useTypedSubscribe";

// Whether the server has somewhere to store chat images.
export default function useChatImagesEnabled(): boolean {
  useTypedSubscribe(enabledChatImage);
  return useTracker(
    () => EnabledChatImage.findOne("enabledChatImage")?.enabled ?? false,
    [],
  );
}
