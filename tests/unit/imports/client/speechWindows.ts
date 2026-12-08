import { assert } from "chai";
import speechWindows from "../../../../imports/client/voice/speechWindows";

describe("speechWindows", function () {
  const words = (n: number, prefix = "w") =>
    Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(" ");

  it("cuts the words around a hit, in the transcript's own words", function () {
    const text = `${words(15, "a")} the colours are Semaphore, not flags ${words(15, "b")}`;
    const [window, ...rest] = speechWindows(text, ["semaphore"], 3);
    assert.isEmpty(rest);
    assert.equal(window, "the colours are Semaphore, not flags b0");
  });

  it("merges windows that overlap and keeps ones that don't apart", function () {
    const text = `meta ${words(3)} meta ${words(20)} meta`;
    const windows = speechWindows(text, ["meta"], 2);
    assert.deepEqual(windows, [`meta ${words(3)} meta w0 w1`, "w18 w19 meta"]);
  });

  it("finds words loosely: accents, apostrophes, phrases and word starts", function () {
    assert.lengthOf(speechWindows("maybe a vigenere", ["Vigenère"]), 1);
    assert.lengthOf(speechWindows("a knights tour here", ["knight's tour"]), 1);
    assert.lengthOf(speechWindows("it's Morse code", ["morse code"]), 1);
    assert.lengthOf(speechWindows("the logician", ["logic"]), 1);
    assert.isEmpty(speechWindows("morse and code", ["morse code"]));
    assert.isEmpty(speechWindows("a metal box", ["flag"]));
    assert.isEmpty(speechWindows("", ["flag"]));
  });

  it("finds longer words however they're spaced, as the server does", function () {
    assert.deepEqual(speechWindows("a pig pen one", ["pigpen"], 1), [
      "a pig pen one",
    ]);
    assert.deepEqual(speechWindows("a pigpen one", ["pig pen"], 1), [
      "a pigpen one",
    ]);
    assert.lengthOf(speechWindows("cross words", ["crossword"]), 1);
    assert.isEmpty(speechWindows("pig farm", ["pigpen"]));
    assert.isEmpty(speechWindows("met a", ["meta"]));
  });
});
