import { Meteor } from "meteor/meteor";
import Settings from "../lib/models/Settings";
import { VOICE_MODEL_PREFIX } from "../lib/voiceModel";
import { imageBucket, imageObjectUrl } from "./getS3UploadParams";

// Where this version of the voice model is in the image bucket, if it has
// been installed there
export default async function voiceModelBaseUrl(): Promise<string | undefined> {
  // In development only, a local copy of the bucket's files, served with
  // CORS, stands in for the bucket, installed or not
  const localBase = process.env.VOICE_MODEL_LOCAL_BASE;
  if (Meteor.isDevelopment && localBase) {
    return `${localBase.replace(/\/+$/, "")}/${VOICE_MODEL_PREFIX}`;
  }
  const installed = await Settings.findOneAsync({ name: "voice.model" });
  if (
    installed?.name !== "voice.model" ||
    installed.value.prefix !== VOICE_MODEL_PREFIX
  ) {
    return undefined;
  }
  const bucket = await imageBucket();
  return bucket ? imageObjectUrl(bucket, VOICE_MODEL_PREFIX) : undefined;
}
