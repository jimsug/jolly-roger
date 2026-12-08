import TypedPublication from "./TypedPublication";

// The collection the vocabulary arrives in: one document per hunt, keyed by
// the hunt's id, holding `words` (to prompt the transcriber with and to
// match) and `aliases` (other spellings of them, only to match).
export const VOICE_DINGWORD_VOCABULARY_COLLECTION = "voice_dingword_vocabulary";

// The dingwords a transcribing speaker's device listens for in a hunt: those
// of every member who wants voice dings, other than the speaker, with no
// names or ids attached. Only for members who have opted in to transcribing
// their own voice, while the hunt allows voice dingwords.
export default new TypedPublication<{ huntId: string }>(
  "ChatNotifications.publications.voiceDingwordVocabulary",
);
