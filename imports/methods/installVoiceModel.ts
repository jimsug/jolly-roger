import TypedMethod from "./TypedMethod";

// Queues copying the voice dingword model into the image bucket. Admins only.
export default new TypedMethod<void, void>(
  "Settings.methods.installVoiceModel",
);
