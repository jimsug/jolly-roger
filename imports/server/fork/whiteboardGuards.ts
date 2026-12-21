import Guesses from "../../lib/models/Guesses";
import addPuzzleAnswer from "../../methods/addPuzzleAnswer";
import addPuzzleTag from "../../methods/addPuzzleTag";
import createGuess from "../../methods/createGuess";
import destroyPuzzle from "../../methods/destroyPuzzle";
import ensurePuzzleDocument from "../../methods/ensurePuzzleDocument";
import removePuzzleAnswer from "../../methods/removePuzzleAnswer";
import removePuzzleTag from "../../methods/removePuzzleTag";
import setGuessState from "../../methods/setGuessState";
import undestroyPuzzle from "../../methods/undestroyPuzzle";
import updatePuzzle from "../../methods/updatePuzzle";
import assertNotWhiteboardPuzzle from "../assertNotWhiteboardPuzzle";
import { registerMethodGuard } from "./methodGuards";

// The hidden puzzle behind a hunt's board (its chat) can't be given answers,
// guesses, tags or a document, or be deleted or edited, through upstream's
// puzzle methods. The fork's own methods call assertNotWhiteboardPuzzle
// themselves.
for (const method of [
  addPuzzleAnswer,
  addPuzzleTag,
  createGuess,
  destroyPuzzle,
  ensurePuzzleDocument,
  removePuzzleAnswer,
  removePuzzleTag,
  undestroyPuzzle,
  updatePuzzle,
] as const) {
  registerMethodGuard(method as typeof addPuzzleTag, async ({ puzzleId }) => {
    await assertNotWhiteboardPuzzle(puzzleId);
  });
}

registerMethodGuard(setGuessState, async ({ guessId }) => {
  const guess = await Guesses.findOneAsync(guessId, {
    projection: { puzzle: 1 },
  });
  if (guess) {
    await assertNotWhiteboardPuzzle(guess.puzzle);
  }
});
