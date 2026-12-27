import { z } from "zod";
import { nonEmptyString } from "../typedModel/customTypes";
import { Url } from "../typedModel/regexes";

// Notes about a puzzle, written from outside Jolly Roger (a script on the
// puzzle's sheet posts them to /api/updatePuzzleNote) and shown on the Notes
// page.
const PuzzleNoteContent = z.object({
  flavor: nonEmptyString.optional(),
  flavorMeanings: nonEmptyString.array().array().optional(),
  summary: nonEmptyString.optional(),
  theories: nonEmptyString.optional(),
  contactPerson: nonEmptyString.optional(),
  externalLinkText: nonEmptyString.optional(),
  externalLinkUrl: z.string().regex(Url).optional(),
});
export type PuzzleNoteContentType = z.infer<typeof PuzzleNoteContent>;

// The fork's puzzle fields, spread into upstream's schema in ../models/Puzzles.
// The fork also lets expectedAnswerCount be -1, meaning nobody knows how many
// answers the puzzle has yet; such a puzzle never shows as solved until the
// count is corrected.
export const forkPuzzleFields = {
  // When answers last changed, set by whatever adds or removes one, and by
  // marking the puzzle complete with no answer or taking that back. Unset on
  // puzzles answered before it was recorded.
  answersUpdatedAt: z.date().optional(),
  noteContent: PuzzleNoteContent.optional(),
  noteUpdateTs: z.date().optional(),
  // A locked puzzle is one the team hasn't unlocked on the hunt site yet.
  // Members register interest in it and operators unlock it, which is when
  // the puzzle-created hooks run (so Discord hears about it then, not when
  // the placeholder was added).
  locked: z.boolean().optional(),
  lockedSummary: nonEmptyString.optional(),
  // "whiteboard" marks the hidden puzzle that anchors a hunt board's chat and
  // call. Absent means an ordinary puzzle.
  kind: z.enum(["whiteboard"]).optional(),
};

// What creating a puzzle (the method and the API) takes beyond upstream's
// arguments. A blank summary is dropped rather than refused (newPuzzleLock).
export const forkCreatePuzzleArgs = {
  locked: z.boolean().optional(),
  lockedSummary: z.string().optional(),
};
