import getOrCreateTagByName from "../getOrCreateTagByName";

// Resolves several tag names to their tags' ids, without repeats. The names
// go one at a time: resolved side by side (as upstream's addPuzzle does), two
// names for a tag that doesn't exist yet (synonyms such as "loc:x" and
// "where:x", or a group: tag and its meta-for: tag) would each create it.
export default async function getOrCreateTagsByName(
  huntId: string,
  names: readonly string[],
): Promise<string[]> {
  const tagIds = new Set<string>();
  for (const name of names) {
    tagIds.add(await getOrCreateTagByName(huntId, name));
  }
  return [...tagIds];
}
