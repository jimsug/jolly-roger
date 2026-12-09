import { z } from "zod";
import { TagSynonymRuleSchema } from "../tagNames";
import { nonEmptyString } from "../typedModel/customTypes";
import type { ModelType } from "../typedModel/Model";
import { Url } from "../typedModel/regexes";
import SoftDeletedModel from "../typedModel/SoftDeletedModel";
import withCommon from "../typedModel/withCommon";

const SettingDiscriminatedUnion = z.discriminatedUnion("name", [
  z.object({
    name: z.literal("gdrive.credential"),
    value: z.object({
      refreshToken: nonEmptyString,
      email: nonEmptyString,
      id: nonEmptyString.optional(),
    }),
  }),
  z.object({
    name: z.literal("gdrive.root"),
    value: z.object({ id: nonEmptyString }),
  }),
  z.object({
    name: z.literal("gdrive.template.document"),
    value: z.object({ id: nonEmptyString }),
  }),
  z.object({
    name: z.literal("gdrive.template.spreadsheet"),
    value: z.object({ id: nonEmptyString }),
  }),
  z.object({
    name: z.literal("discord.bot"),
    value: z.object({ token: nonEmptyString }),
  }),
  z.object({
    name: z.literal("discord.guild"),
    value: z.object({
      guild: z.object({ id: nonEmptyString, name: nonEmptyString }),
    }),
  }),
  z.object({
    name: z.literal("email.branding"),
    value: z.object({
      from: nonEmptyString.optional(),
      enrollAccountMessageSubjectTemplate: nonEmptyString.optional(),
      enrollAccountMessageTemplate: nonEmptyString.optional(),
      existingJoinMessageSubjectTemplate: nonEmptyString.optional(),
      existingJoinMessageTemplate: nonEmptyString.optional(),
    }),
  }),
  z.object({
    name: z.literal("teamname"),
    value: z.object({ teamName: nonEmptyString }),
  }),
  z.object({
    name: z.literal("language"),
    value: z.object({ language: nonEmptyString }),
  }),
  z.object({
    name: z.literal("google.script"),
    value: z.object({
      sharedSecret: nonEmptyString,
      scriptId: nonEmptyString,
      contentHash: nonEmptyString,
      endpointUrl: nonEmptyString.optional(),
    }),
  }),
  z.object({
    // The board service that hunt boards are created on and embedded from:
    // where it is, the secret shared with it (it signs the tokens viewers
    // carry and is the bearer secret on its API), and the Jolly Roger
    // account the service reads hunts as, which configureBoardService makes.
    name: z.literal("board.service"),
    value: z.object({
      url: z.string().regex(Url),
      secret: nonEmptyString,
      serviceUserId: nonEmptyString,
    }),
  }),
  z.object({
    name: z.literal("s3.image_bucket"),
    value: z.object({
      bucketName: nonEmptyString,
      bucketRegion: nonEmptyString,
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
]);

const Setting = withCommon(SettingDiscriminatedUnion);

export const SettingNames = SettingDiscriminatedUnion.options.map((option) => {
  return option.shape.name.value;
});
export type SettingNameType = (typeof SettingNames)[number];

const Settings = new SoftDeletedModel("jr_settings", Setting);
Settings.addIndex({ name: 1 }, { unique: true });
export type SettingType = ModelType<typeof Settings>;

export default Settings;
