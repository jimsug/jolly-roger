import { Meteor } from "meteor/meteor";
import { useTracker } from "meteor/react-meteor-data";
import { notifiesOfGuessesByDefault } from "../../../../lib/fork/permissions";
import type { HuntType } from "../../../../lib/models/Hunts";

// Whether the guess queue's notifications switch reads On before you choose,
// matching the notification center's default (see notifiesOfGuessesByDefault)
const useGuessQueueNotifyByDefault = (hunt: HuntType | undefined) =>
  useTracker(() => notifiesOfGuessesByDefault(Meteor.user(), hunt), [hunt]);

export default useGuessQueueNotifyByDefault;
