import { check } from "meteor/check";
import { Meteor } from "meteor/meteor";
import Logger from "../../Logger";
import installVoiceModelJob from "../../lib/jobs/installVoiceModel";
import MeteorUsers from "../../lib/models/MeteorUsers";
import { userMayConfigureAWS } from "../../lib/permission_stubs";
import installVoiceModel from "../../methods/installVoiceModel";
import { imageBucket } from "../getS3UploadParams";
import enqueueJob from "../jobs/framework/enqueueJob";
import defineMethod from "./defineMethod";

defineMethod(installVoiceModel, {
  async run() {
    check(this.userId, String);
    if (!userMayConfigureAWS(await MeteorUsers.findOneAsync(this.userId))) {
      throw new Meteor.Error(401, "Must be admin to install the voice model");
    }
    if (!(await imageBucket())) {
      throw new Meteor.Error(400, "Configure an image bucket first");
    }

    Logger.info("Queueing voice model install", { user: this.userId });
    await enqueueJob(installVoiceModelJob, {});
  },
});
