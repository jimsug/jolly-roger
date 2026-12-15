import z from "zod";
import TypedMethod from "./TypedMethod";

// The passage this server has set for voice samples, or null for the
// built-in one (which the client has, translated)
export default new TypedMethod(
  "Settings.methods.voiceSamplePassage",
  z.tuple([]),
  z.string().nullable(),
);
