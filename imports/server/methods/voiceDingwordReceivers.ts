import { check } from "meteor/check";
import MeteorUsers from "../../lib/models/MeteorUsers";
import voiceDingwordReceivers from "../../methods/voiceDingwordReceivers";
import { loggedIn } from "../access";
import defineMethod from "./defineMethod";

defineMethod(voiceDingwordReceivers, {
  access: loggedIn,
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
