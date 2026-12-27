import { Meteor } from "meteor/meteor";
import Tags from "../../lib/models/Tags";
import {
  canonicalTagName,
  MAX_TAG_NAME_LENGTH,
  normalizeTagName,
} from "../../lib/tagNames";
import renameTag from "../../methods/renameTag";
import { huntMember, loggedIn } from "../access";
import renameOrMergeTag from "../renameOrMergeTag";
import currentTagSynonyms from "../tagSynonyms";
import defineMethod from "./defineMethod";

defineMethod(renameTag, {
  async access(maybeUser, { tagId }) {
    const { user } = loggedIn(maybeUser);
    const tag = await Tags.findOneAsync(tagId);
    if (!tag) {
      throw new Meteor.Error(404, `Tag ${tagId} not found`);
    }
    huntMember(user, { huntId: tag.hunt });
    return { tag };
  },
  async run({ name, keepOldNameAsAlias }, { tag }) {
    // A synonym is stored under its canonical name, as for a new tag (see
    // getOrCreateTagByName)
    const newName = canonicalTagName(
      normalizeTagName(name),
      currentTagSynonyms(),
    );
    if (!newName) {
      throw new Meteor.Error(400, "Tag name must not be empty");
    }
    if (newName.length > MAX_TAG_NAME_LENGTH) {
      throw new Meteor.Error(
        400,
        `Tag name must be at most ${MAX_TAG_NAME_LENGTH} characters`,
      );
    }

    await renameOrMergeTag(tag, newName, keepOldNameAsAlias ?? false);
  },
});
