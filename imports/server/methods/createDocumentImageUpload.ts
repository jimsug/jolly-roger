import { Random } from "meteor/random";
import createDocumentImageUpload from "../../methods/createDocumentImageUpload";
import { documentMember } from "../access";
import assertUploadableImageType from "../assertUploadableImageType";
import getS3UploadParams from "../getS3UploadParams";
import defineMethod from "./defineMethod";

defineMethod(createDocumentImageUpload, {
  access: documentMember,
  run({ filename, mimeType }, { document }) {
    assertUploadableImageType(mimeType);

    // Only plain characters from the filename go in the key: anything else
    // could read as part of the upload policy or break the image's address.
    const safeName = filename.replaceAll(/[^A-Za-z0-9._-]/g, "_");
    const key = `${document.hunt}/${document._id}/${Random.id()}-${safeName}`;

    return getS3UploadParams(key, mimeType);
  },
});
