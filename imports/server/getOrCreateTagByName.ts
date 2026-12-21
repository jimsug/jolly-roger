import Logger from "../Logger";
import Tags from "../lib/models/Tags";
import resolveTagName from "./fork/tagResolver";

export default async function getOrCreateTagByName(
  huntId: string,
  requestedName: string,
): Promise<string> {
  const resolved = await resolveTagName(huntId, requestedName);
  if ("tagId" in resolved) {
    return resolved.tagId;
  }
  const { name } = resolved;
  const existingTag = await Tags.findOneAsync({ hunt: huntId, name });
  if (existingTag) {
    return existingTag._id;
  }

  Logger.info("Creating a new tag", { hunt: huntId, name });
  const newTagId = await Tags.insertAsync({ hunt: huntId, name });

  // When creating a `group:*` tag, also ensure a matching `meta-for:` tag exists.
  if (name.startsWith("group:")) {
    const groupName = name.slice("group:".length);
    const metaTagName = `meta-for:${groupName}`;
    await getOrCreateTagByName(huntId, metaTagName);
  }

  return newTagId;
}
