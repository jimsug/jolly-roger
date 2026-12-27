import { useTracker } from "meteor/react-meteor-data";
import { notifiesOfGuessesByDefault } from "../../../../lib/fork/permissions";
import type { HuntType } from "../../../../lib/models/Hunts";
import { useMeteorUser } from "../../../hooks/useMeteorUser";

// Whether the guess queue's notifications switch reads On before you choose,
// matching the notification center's default (see notifiesOfGuessesByDefault)
const useGuessQueueNotifyByDefault = (hunt: HuntType | undefined) => {
  const user = useMeteorUser();
  return useTracker(() => notifiesOfGuessesByDefault(user, hunt), [user, hunt]);
};

export default useGuessQueueNotifyByDefault;
