import { Meteor } from "meteor/meteor";
import { Id } from "../../lib/typedModel/regexes";
import { imageBucket, imageObjectUrl } from "../getS3UploadParams";

// Images on the board and in chat and comments are objects uploaded as chat
// images are (see createChatImageUpload): in the image bucket, keyed by this
// hunt's id, a puzzle's id and the upload's own. That keeps readers'
// browsers from fetching anything from anywhere else, and keeps another
// hunt's images (which go when that hunt is purged) out. Anything else,
// including when there's no bucket, is refused.
export async function assertStoredImages(huntId: string, urls: string[]) {
  if (urls.length === 0) return;
  const bucket = await imageBucket();
  const prefix = bucket ? imageObjectUrl(bucket, "") : undefined;
  urls.forEach((url) => {
    const key =
      prefix && url.startsWith(prefix) ? url.slice(prefix.length) : "";
    const parts = key.split("/");
    if (
      parts.length !== 3 ||
      parts[0] !== huntId ||
      !parts.every((part) => Id.test(part))
    ) {
      throw new Meteor.Error(400, "That image isn't one we stored");
    }
  });
}
