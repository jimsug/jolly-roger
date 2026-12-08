import { foldDingwordText } from "../../lib/dingwordLogic";

// How many words either side of a possible dingword go to the server
export const WINDOW_RADIUS = 10;

// A word as matching sees it: folded (no accents or case) and without the
// punctuation a transcript sticks to it
const comparable = (token: string) =>
  token.replaceAll(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

// The forms of a vocabulary word to look for, each as a list of tokens: as
// folded, and run together at an apostrophe ("knights tour")
function forms(word: string): string[][] {
  return [
    ...new Set([
      foldDingwordText(word),
      foldDingwordText(word.replaceAll(/['‘’]/g, "")),
    ]),
  ]
    .map((form) => form.split(" ").map(comparable).filter(Boolean))
    .filter((tokens) => tokens.length > 0);
}

// The parts of a transcript worth checking on the server: the few words
// around each place a vocabulary word might be, in the transcript's own
// words, with overlapping windows merged. Generous on purpose (the last
// word of a match may be the start of a longer one, as if everyone used
// open matching), since the server does the real matching; the rest of the
// transcript never leaves the device.
export default function speechWindows(
  transcript: string,
  vocabulary: string[],
  radius = WINDOW_RADIUS,
): string[] {
  const words = transcript.trim().split(/\s+/).filter(Boolean);
  // Each folded token, and which of the transcript's words it came from
  const tokens: { token: string; word: number }[] = [];
  words.forEach((word, index) => {
    foldDingwordText(word)
      .split(" ")
      .map(comparable)
      .filter(Boolean)
      .forEach((token) => tokens.push({ token, word: index }));
  });

  const vocabularyForms = vocabulary.flatMap(forms);
  const hits: [number, number][] = [];
  for (let start = 0; start < tokens.length; start++) {
    for (const form of vocabularyForms) {
      const end = start + form.length - 1;
      if (end >= tokens.length) continue;
      const matches = form.every((part, i) => {
        const token = tokens[start + i]!.token;
        return i === form.length - 1 ? token.startsWith(part) : token === part;
      });
      if (matches) {
        hits.push([tokens[start]!.word, tokens[end]!.word]);
      }
    }
  }

  const ranges: [number, number][] = [];
  for (const [first, last] of hits.toSorted((a, b) => a[0] - b[0])) {
    const from = Math.max(0, first - radius);
    const to = Math.min(words.length - 1, last + radius);
    const previous = ranges.at(-1);
    if (previous && from <= previous[1] + 1) {
      previous[1] = Math.max(previous[1], to);
    } else {
      ranges.push([from, to]);
    }
  }
  return ranges.map(([from, to]) => words.slice(from, to + 1).join(" "));
}
