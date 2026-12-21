import {
  dingwordsMatchingMessage,
  foldDingwordText,
} from "../../lib/fork/dingwordMatch";

// The sentences read aloud to find which dingwords a speaker's voice gets
// misheard as (docs/voice-dingwords.md, "Calibration"). Hunt chatter rather
// than a list, since people read lists in a careful voice nobody uses on a
// call, and the mistakes in a sentence are the ones made live.
const TEMPLATES: [string, string][] = [
  ["Has anyone finished the", "puzzle yet?"],
  ["I think the answer might be", "but I'm not sure."],
  ["Can someone look at the", "one with me?"],
  ["We've got", "written down next to the third clue."],
  ["Is it", "or something else entirely?"],
  ["Okay, the", "one is still open on the board."],
];

// The most words one reading covers: each is read twice, so a dozen
// sentences, about a minute
export const MAX_READING_WORDS = 6;

export type ReadingSentence = {
  word: string;
  before: string;
  after: string;
  text: string;
};

// Two sentences per word, from different templates, with each word's two
// readings apart
function sentence(word: string, template: number): ReadingSentence {
  const [before, after] = TEMPLATES[template % TEMPLATES.length]!;
  return { word, before, after, text: `${before} ${word} ${after}` };
}

export function buildReading(words: string[]): ReadingSentence[] {
  const picked = words.slice(0, MAX_READING_WORDS);
  return [
    ...picked.map((word, i) => sentence(word, i)),
    ...picked.map((word, i) => sentence(word, i + 3)),
  ];
}

// Which words to read: the longest first, since rare and long words are the
// ones a transcriber gets wrong, leaving out ones already read
export function pickReadingWords(
  words: string[],
  alreadyRead: string[] = [],
): string[] {
  const done = new Set(alreadyRead.map(foldDingwordText));
  return [...new Set(words)]
    .filter((w) => !done.has(foldDingwordText(w)))
    .toSorted((a, b) => b.length - a.length || a.localeCompare(b))
    .slice(0, MAX_READING_WORDS);
}

const tokens = (text: string) =>
  foldDingwordText(text)
    .split(" ")
    .map((t) => t.replaceAll(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);

// What came out where the dingword was read: the words between the end of
// the sentence's opening and the start of its closing, if both can be found
export function heardAs(
  sentence: ReadingSentence,
  transcript: string,
): string | undefined {
  const heard = tokens(transcript);
  const before = tokens(sentence.before).slice(-2);
  const after = tokens(sentence.after).slice(0, 2);
  const find = (needle: string[], from: number) => {
    for (let i = from; i + needle.length <= heard.length; i++) {
      if (needle.every((t, j) => heard[i + j] === t)) return i;
    }
    return -1;
  };
  const start = find(before, 0);
  if (start === -1) return undefined;
  const from = start + before.length;
  const end = find(after, from);
  if (end === -1 || end === from) return undefined;
  return heard.slice(from, end).join(" ");
}

export type ReadingResult =
  // Came out right every time
  | { word: string; kind: "heard" }
  // Came out as the same other thing every time
  | { word: string; kind: "misheard"; heard: string }
  // Right once, or wrong in different ways, or the sentence couldn't be
  // lined up: nothing to learn from it
  | { word: string; kind: "unclear"; heard: string[] };

export function judgeReading(
  sentences: ReadingSentence[],
  transcripts: string[],
): ReadingResult[] {
  const words = [...new Set(sentences.map((s) => s.word))];
  return words.map((word): ReadingResult => {
    const readings = sentences
      .map((sentence, i) => ({ sentence, transcript: transcripts[i] ?? "" }))
      .filter(({ sentence }) => sentence.word === word);
    const right = readings.map(
      ({ transcript }) =>
        dingwordsMatchingMessage(
          foldDingwordText(transcript),
          { dingwords: [word] },
          { folded: true },
        ).length > 0,
    );
    if (right.every(Boolean)) {
      return { word, kind: "heard" };
    }
    const heard = readings.map(({ sentence, transcript }) =>
      heardAs(sentence, transcript),
    );
    const forms = new Set(heard);
    const [only] = forms;
    if (!right.some(Boolean) && forms.size === 1 && only) {
      return { word, kind: "misheard", heard: only };
    }
    // Only what it was misheard as, not the times it came out right
    return {
      word,
      kind: "unclear",
      heard: heard.filter((h, i): h is string => !!h && !right[i]),
    };
  });
}
