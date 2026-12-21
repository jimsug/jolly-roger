import { z } from "zod";
import { TagSynonymRuleSchema } from "../tagNames";
import { nonEmptyString } from "../typedModel/customTypes";
import { Url } from "../typedModel/regexes";

// The fork's settings, spread into upstream's union in ../models/Settings
export const forkSettingsVariants = [
  z.object({
    // The board service that hunt boards are created on and embedded from:
    // where it is, the secret shared with it (it signs the tokens viewers
    // carry and is the bearer secret on its API), and the Jolly Roger account
    // the service reads hunts as, which configureBoardService makes.
    name: z.literal("board.service"),
    value: z.object({
      url: z.string().regex(Url),
      secret: nonEmptyString,
      serviceUserId: nonEmptyString,
    }),
  }),
  z.object({
    // The voice dingword model files installed in the image bucket, under
    // this prefix (see imports/lib/voiceModel.ts)
    name: z.literal("voice.model"),
    value: z.object({
      prefix: nonEmptyString,
      installedAt: z.date(),
    }),
  }),
  z.object({
    // The passage people read for a voice sample on this server, replacing
    // DEFAULT_VOICE_SAMPLE_PASSAGE in imports/lib/voiceSamplePassage.ts
    name: z.literal("voice.samplePassage"),
    value: z.object({ text: nonEmptyString }),
  }),
  z.object({
    name: z.literal("server.settings"),
    value: z.object({
      // Comma-separated tag names that new hunts start with, overriding the
      // built-in list in imports/lib/defaultHuntTags.ts.
      defaultHuntTags: nonEmptyString.optional(),
    }),
  }),
  z.object({
    // Tag synonyms for every hunt, replacing TAG_SYNONYMS in
    // imports/lib/tagNames.ts. An empty list turns synonyms off.
    name: z.literal("tag.synonyms"),
    value: z.object({ rules: TagSynonymRuleSchema.array() }),
  }),
] as const;
