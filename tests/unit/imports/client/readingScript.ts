import { assert } from "chai";
import { applyRewrites } from "../../../../imports/client/voice/calibration";
import {
  buildReading,
  heardAs,
  judgeReading,
  MAX_READING_WORDS,
  pickReadingWords,
} from "../../../../imports/client/voice/readingScript";

describe("readingScript", function () {
  it("reads each word twice in different sentences, the two readings apart", function () {
    const reading = buildReading(["Siobhan", "nonogram"]);
    assert.deepEqual(
      reading.map((s) => s.word),
      ["Siobhan", "nonogram", "Siobhan", "nonogram"],
    );
    assert.notEqual(reading[0]!.text, reading[2]!.text);
    assert.include(reading[0]!.text, "Siobhan");
  });

  it("picks the longest words not already read, a few at a time", function () {
    const words = [
      "meta",
      "slitherlink",
      "Siobhan",
      "semaphore",
      "kakuro",
      "nonogram",
      "pigpen",
      "braille",
    ];
    const picked = pickReadingWords(words, ["slitherlink"]);
    assert.lengthOf(picked, MAX_READING_WORDS);
    assert.deepEqual(picked.slice(0, 2), ["semaphore", "nonogram"]);
    assert.notInclude(picked, "slitherlink");
  });

  it("finds what came out where the word was read", function () {
    const [sentence] = buildReading(["Siobhan"]);
    assert.equal(
      heardAs(sentence!, "Has anyone finished the Shavon puzzle yet?"),
      "shavon",
    );
    assert.equal(
      heardAs(sentence!, "anyone finished the vision of the era puzzle yet"),
      "vision of the era",
    );
    assert.isUndefined(heardAs(sentence!, "something else entirely"));
  });

  it("only learns from a word misheard the same way both times", function () {
    const reading = buildReading(["Siobhan", "nonogram", "Vigenère"]);
    const said = (word: string, as: string) =>
      reading
        .map((s) => s.text)
        .map((t) => (t.includes(word) ? t.replace(word, as) : t));
    let transcripts = reading.map((s) => s.text);
    transcripts = said("Siobhan", "Shavon").map((t, i) =>
      reading[i]!.word === "Siobhan" ? t : transcripts[i]!,
    );
    // Vigenère: right once, wrong once
    transcripts[2] = reading[2]!.text.replace("Vigenère", "vision here");
    assert.deepEqual(judgeReading(reading, transcripts), [
      { word: "Siobhan", kind: "misheard", heard: "shavon" },
      { word: "nonogram", kind: "heard" },
      { word: "Vigenère", kind: "unclear", heard: ["vision here"] },
    ]);
  });

  it("rewrites a speaker's version of a word back to the dingword", function () {
    const rewrites = [
      { heard: "shavon", word: "Siobhan" },
      { heard: "vision of the era", word: "Vigenère" },
    ];
    assert.equal(
      applyRewrites(
        "Shavon thinks it's a vision of the era, not shavons",
        rewrites,
      ),
      "Siobhan thinks it's a Vigenère, not shavons",
    );
  });
});
