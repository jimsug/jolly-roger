import TypedMethod from "./TypedMethod";

// Where a browser loads the voice dingword model from, or null when it isn't
// installed (no image bucket, or not this version yet).
export default new TypedMethod<void, { baseUrl: string } | null>(
  "Settings.methods.voiceModelLocation",
);
