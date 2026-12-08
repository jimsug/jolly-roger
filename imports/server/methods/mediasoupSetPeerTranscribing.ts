import { Meteor } from "meteor/meteor";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Peers from "../../lib/models/mediasoup/Peers";
import mediasoupSetPeerTranscribing, {
  MediasoupSetPeerTranscribingArgs,
} from "../../methods/mediasoupSetPeerTranscribing";
import voiceDingwordsAllowed from "../voiceDingwordsAllowed";
import defineMethod from "./defineMethod";
import parseMethodArgs from "./parseMethodArgs";

defineMethod(mediasoupSetPeerTranscribing, {
  validate(arg) {
    return parseMethodArgs(MediasoupSetPeerTranscribingArgs, arg);
  },

  async run({ peerId, transcribing }) {
    if (!this.userId) {
      throw new Meteor.Error(401, "Not logged in");
    }

    const peer = await Peers.findOneAsync(peerId);
    if (!peer) {
      throw new Meteor.Error(404, "Peer not found");
    }
    if (peer.createdBy !== this.userId) {
      throw new Meteor.Error(403, "Not allowed");
    }

    // Turning it off is always allowed. Turning it on needs the hunt to
    // allow it and the user to have opted in, so the badge never claims
    // something reportCallSpeech would refuse.
    if (transcribing) {
      const user = await MeteorUsers.findOneAsync(this.userId, {
        projection: { voiceTranscription: 1 },
      });
      if (
        !user?.voiceTranscription ||
        !(await voiceDingwordsAllowed(peer.hunt))
      ) {
        throw new Meteor.Error(403, "Voice dingwords are off");
      }
    }

    await Peers.updateAsync(peerId, { $set: { transcribing } });
  },
});
