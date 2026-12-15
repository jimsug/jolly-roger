import z from "zod";
import TypedMethod from "./TypedMethod";

// Queues copying the voice dingword model into the image bucket. Admins only.
export default new TypedMethod(
  "Settings.methods.installVoiceModel",
  z.tuple([]),
  z.void(),
);
