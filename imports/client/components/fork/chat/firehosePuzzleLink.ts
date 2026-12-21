import type { TFunction } from "i18next";
import Puzzles from "../../../../lib/models/Puzzles";

// How a link to another puzzle reads in the firehose's plain text
export default function firehosePuzzleLink(puzzleId: string, t: TFunction) {
  return t("chat.firehose.puzzleLink", "[puzzle: {{title}}]", {
    title: Puzzles.findOne(puzzleId)?.title ?? "???",
    // The text lands in a text node (and the firehose search), so HTML
    // escaping would only show entities; this goes once both i18n inits turn
    // escapeValue off
    interpolation: { escapeValue: false },
  });
}
