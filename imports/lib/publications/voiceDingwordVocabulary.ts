import z from "zod";
import TypedPublication from "./TypedPublication";

// The collection the vocabulary arrives in: one document per subscription,
// keyed by vocabularyId, holding `words` (to prompt the transcriber with and
// to match) and `aliases` (other spellings of them, only to match).
export const VOICE_DINGWORD_VOCABULARY_COLLECTION = "voice_dingword_vocabulary";

// The hunt's whole vocabulary, or the part a puzzle's call needs
export function vocabularyId(huntId: string, puzzleId?: string) {
  return puzzleId ? `${huntId}/${puzzleId}` : huntId;
}

// The dingwords a transcribing speaker's device listens for in a hunt: those
// of every member who wants voice dings, other than the speaker, with no
// names or ids attached. Only for members who have opted in to transcribing
// their own voice, while the hunt allows voice dingwords. With a puzzle, it
// leaves out anyone in that puzzle's call, who hears it anyway and is never
// dinged for it.
//
// Words come in turns, one from each receiver (each's longest first), so
// when the transcriber's prompt can't hold them all, nobody's long list
// crowds out everyone else's.
export default new TypedPublication(
  "ChatNotifications.publications.voiceDingwordVocabulary",
  z.tuple([
    z.strictObject({
      huntId: z.string(),
      puzzleId: z.string().optional(),
    }),
  ]),
);
