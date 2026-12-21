import { Meteor } from "meteor/meteor";
import Tags from "../../lib/models/Tags";
import {
  canonicalTagName,
  isGroupTag,
  MAX_TAG_NAME_LENGTH,
  META_FOR_TAG_PREFIX,
  normalizeTagName,
  tagPrefixValue,
  tagSynonymMatcher,
} from "../../lib/tagNames";
import currentTagSynonyms from "../tagSynonyms";

// What getOrCreateTagByName works from, before upstream's own lookup: an
// existing tag the name resolves to, or the name a new tag is created under.
//
// The name is normalised (see normalizeTagName) and matched against existing
// tags and their aliases ignoring case, so "  Group:Events " resolves to
// "group:events". Synonyms (the server-wide table, see currentTagSynonyms)
// match too: "loc:atrium" finds an existing "where:atrium" and "where:atrium"
// an existing "loc:atrium". A new tag is created under the canonical name,
// which must fit MAX_TAG_NAME_LENGTH along with the meta-for: tag a group:
// tag brings.
export default async function resolveTagName(
  huntId: string,
  name: string,
): Promise<{ tagId: string } | { name: string }> {
  const cleanName = normalizeTagName(name);
  if (!cleanName) {
    throw new Meteor.Error(400, "Tag name must not be empty");
  }

  // Prefer an exact match so that tags differing only by case (which older
  // data may contain) resolve to the one actually named.
  const exactTag = await Tags.findOneAsync({ hunt: huntId, name: cleanName });
  if (exactTag) {
    return { tagId: exactTag._id };
  }

  const synonyms = currentTagSynonyms();
  const canonicalName = canonicalTagName(cleanName, synonyms);
  if (canonicalName !== cleanName) {
    const canonicalTag = await Tags.findOneAsync({
      hunt: huntId,
      name: canonicalName,
    });
    if (canonicalTag) {
      return { tagId: canonicalTag._id };
    }
  }

  const matcher = tagSynonymMatcher(cleanName, synonyms);
  const existingTag = await Tags.findOneAsync({
    hunt: huntId,
    $or: [{ name: matcher }, { aliases: matcher }],
  });
  if (existingTag) {
    return { tagId: existingTag._id };
  }

  // A group: tag brings a meta-for: tag, a few characters longer, with it,
  // so that has to fit too before either is made.
  const metaForName = isGroupTag(canonicalName, synonyms)
    ? `${META_FOR_TAG_PREFIX}${tagPrefixValue(canonicalName, synonyms) ?? ""}`
    : undefined;
  if (
    canonicalName.length > MAX_TAG_NAME_LENGTH ||
    (metaForName?.length ?? 0) > MAX_TAG_NAME_LENGTH
  ) {
    throw new Meteor.Error(
      400,
      `Tag name must be at most ${MAX_TAG_NAME_LENGTH} characters`,
    );
  }

  return { name: canonicalName };
}
