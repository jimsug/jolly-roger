import { Meteor } from "meteor/meteor";
import Logger from "../../Logger";
import installVoiceModelJob from "../../lib/jobs/installVoiceModel";
import installVoiceModel from "../../methods/installVoiceModel";
import { admin } from "../access";
import { imageBucket } from "../getS3UploadParams";
import enqueueJob from "../jobs/framework/enqueueJob";
import defineMethod from "./defineMethod";

defineMethod(installVoiceModel, {
  access: admin,
  async run() {
    if (!(await imageBucket())) {
      throw new Meteor.Error(400, "Configure an image bucket first");
    }

    Logger.info("Queueing voice model install", { user: this.userId });
    await enqueueJob(installVoiceModelJob, {});
  },
});
