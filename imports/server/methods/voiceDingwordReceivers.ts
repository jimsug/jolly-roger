import { check } from "meteor/check";
import MeteorUsers from "../../lib/models/MeteorUsers";
import voiceDingwordReceivers, {
  VoiceDingwordReceiversArgs,
} from "../../methods/voiceDingwordReceivers";
import defineMethod from "./defineMethod";
import parseMethodArgs from "./parseMethodArgs";

defineMethod(voiceDingwordReceivers, {
  validate(arg) {
    return parseMethodArgs(VoiceDingwordReceiversArgs, arg);
  },

  async run({ huntId }) {
    check(this.userId, String);
    const self = await MeteorUsers.findOneAsync(this.userId, {
      projection: { hunts: 1 },
    });
    if (!self?.hunts?.includes(huntId)) {
      return false;
    }
    const receiver = await MeteorUsers.findOneAsync(
      {
        _id: { $ne: this.userId },
        hunts: huntId,
        voiceDingwords: true,
        "dingwords.0": { $exists: true },
      },
      { projection: { _id: 1 } },
    );
    return !!receiver;
  },
});
