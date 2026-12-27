import { Random } from "meteor/random";
import createChatImageUpload from "../../methods/createChatImageUpload";
import { puzzleMember } from "../access";
import assertUploadableImageType from "../assertUploadableImageType";
import getS3UploadParams from "../getS3UploadParams";
import defineMethod from "./defineMethod";

defineMethod(createChatImageUpload, {
  access: puzzleMember,
  run({ mimeType }, { puzzle }) {
    assertUploadableImageType(mimeType);

    const key = `${puzzle.hunt}/${puzzle._id}/${Random.id()}`;

    return getS3UploadParams(key, mimeType);
  },
});
