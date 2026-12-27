import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import Logger from "../../Logger";
import { userMayConfigureBoard } from "../../lib/fork/permissions";
import MeteorUsers from "../../lib/models/MeteorUsers";
import Settings from "../../lib/models/Settings";
import configureClearBoardService from "../../methods/configureClearBoardService";
import { loggedIn } from "../access";
import defineMethod from "./defineMethod";

defineMethod(configureClearBoardService, {
  access: loggedIn,
  async run() {
    check(this.userId, String);
    if (!userMayConfigureBoard(await MeteorUsers.findOneAsync(this.userId))) {
      throw new Meteor.Error(401, "Must be admin to configure the board");
    }
    Logger.info("Clearing board service", { user: this.userId });
    await Settings.removeAsync({ name: "board.service" });
  },
});
