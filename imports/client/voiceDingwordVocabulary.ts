import { Mongo } from "meteor/mongo";
import { VOICE_DINGWORD_VOCABULARY_COLLECTION } from "../lib/publications/voiceDingwordVocabulary";

// Client-only: filled by the voiceDingwordVocabulary publication, one
// document per hunt
const VoiceDingwordVocabulary = new Mongo.Collection<{
  _id: string;
  words: string[];
  aliases?: string[];
}>(VOICE_DINGWORD_VOCABULARY_COLLECTION);

export default VoiceDingwordVocabulary;
