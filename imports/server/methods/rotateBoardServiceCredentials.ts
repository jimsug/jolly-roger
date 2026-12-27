import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import { userMayConfigureBoard } from "../../lib/fork/permissions";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Settings from "../../lib/models/Settings";
import rotateBoardServiceCredentials from "../../methods/rotateBoardServiceCredentials";
import { loggedIn } from "../access";
import {
  addServiceAccountToAllHunts,
  rotateBoardServiceCredentials as rotate,
} from "../boardServiceAccount";
import defineMethod from "./defineMethod";

defineMethod(rotateBoardServiceCredentials, {
  access: loggedIn,
  async run() {
    check(this.userId, String);
    if (!userMayConfigureBoard(await MeteorUsers.findOneAsync(this.userId))) {
      throw new Meteor.Error(401, "Must be admin to configure the board");
    }
    const service = await Settings.findOneAsync({ name: "board.service" });
    if (!service) {
      throw new Meteor.Error(400, "The board service isn't set up");
    }
    const credentials = await rotate(service.value.serviceUserId);
    await addServiceAccountToAllHunts(service.value.serviceUserId);
    return credentials;
  },
});
