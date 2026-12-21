// The fork's circuit breakers, listed after upstream's in ../models/FeatureFlags
export const FORK_FLAG_NAMES = [
  "disable.board",
  "disable.gdrive_document_cache",
  "disable.new_puzzle_notifications",
  "disable.puzzle_notes",
  "disable.voice_dingwords",
] as const;
