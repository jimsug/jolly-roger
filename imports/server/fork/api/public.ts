import express from "express";
import health from "../../api/resources/health";
import updatePuzzleNote from "../../api/resources/updatePuzzleNote";

// Routes mounted here answer without an API key, so ../../api mounts this router
// ahead of its authenticator. The health check returns nothing but whether the
// database answers, for uptime monitors. The puzzle-note endpoint is here
// because a script attached to a puzzle's Google Sheet posts the sheet's notes
// and identifies the puzzle by hunt id and document id, and it has no way to
// hold a key. Anyone who knows those two ids can rewrite the notes of that
// puzzle, so keep this router to endpoints with that risk profile or less.
const forkPublicApi = express.Router();
forkPublicApi.use("/health", health);
forkPublicApi.use("/updatePuzzleNote", updatePuzzleNote);

export default forkPublicApi;
