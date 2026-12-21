import { nonEmptyString } from "../typedModel/customTypes";

// The fork's tag fields, spread into upstream's schema in ../models/Tags
export const forkTagFields = {
  // Former names of this tag, kept when a tag is renamed or merged with the
  // alias option. getOrCreateTagByName resolves them to this tag.
  aliases: nonEmptyString.array().optional(),
};
