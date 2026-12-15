import z from "zod";
import TypedMethod from "./TypedMethod";

// Sets the server-wide comma-separated list of tags that new hunts start
// with. Leaving it unset falls back to the built-in list.
export default new TypedMethod(
  "Setup.methods.configureDefaultHuntTags",
  z.tuple([
    z.strictObject({
      defaultHuntTags: z.string().optional(),
    }),
  ]),
  z.void(),
);
