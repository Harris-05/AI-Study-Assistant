import test from "node:test";
import assert from "node:assert/strict";
import { formatClock, splitByQuery, countMatches, nextRate, wordCount } from "./transcriptTools.js";

test("clock shows minutes and seconds, and hours when needed", () => {
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(7), "0:07");
  assert.equal(formatClock(247), "4:07");
  assert.equal(formatClock(3725), "1:02:05");
});

test("clock copes with unknown and negative values", () => {
  assert.equal(formatClock(NaN), "0:00");
  assert.equal(formatClock(undefined), "0:00");
  assert.equal(formatClock(-5), "0:00");
  assert.equal(formatClock(Infinity), "0:00");
});

test("playback speed cycles through the list and wraps around", () => {
  assert.equal(nextRate(1), 1.25);
  assert.equal(nextRate(1.25), 1.5);
  assert.equal(nextRate(1.5), 2);
  assert.equal(nextRate(2), 0.75);
  assert.equal(nextRate(0.75), 1);
  assert.equal(nextRate(3), 1);
});

test("no query leaves the text whole", () => {
  assert.deepEqual(splitByQuery("hello world", ""), [{ text: "hello world", match: false }]);
  assert.deepEqual(splitByQuery("hello world", "   "), [{ text: "hello world", match: false }]);
});

test("matches are split out and case does not matter", () => {
  assert.deepEqual(splitByQuery("The Router and the router", "router"), [
    { text: "The ", match: false },
    { text: "Router", match: true },
    { text: " and the ", match: false },
    { text: "router", match: true },
  ]);
});

test("text with no match comes back as one piece", () => {
  assert.deepEqual(splitByQuery("nothing here", "xyz"), [{ text: "nothing here", match: false }]);
});

test("a query without diacritics finds Arabic written with them", () => {
  const text = "فَإِنَّ اللَّهَ يَعْلَمُهُ";
  const parts = splitByQuery(text, "الله");
  const hit = parts.find((p) => p.match);
  assert.equal(hit.text, "اللَّهَ");
  assert.equal(parts.map((p) => p.text).join(""), text);
});

test("pieces always join back into the original text", () => {
  const text = "اللہ تعالیٰ نے فرمایا اللہ";
  for (const q of ["اللہ", "نے", "x", "ا"]) {
    assert.equal(splitByQuery(text, q).map((p) => p.text).join(""), text);
  }
});

test("matches are counted across paragraphs", () => {
  assert.equal(countMatches(["a router", "no", "router router"], "router"), 3);
  assert.equal(countMatches(["a router"], ""), 0);
  assert.equal(countMatches([], "x"), 0);
});

test("words are counted in Urdu and English", () => {
  assert.equal(wordCount("یہ ایک سادہ بات ہے"), 5);
  assert.equal(wordCount("one  two\n\nthree"), 3);
  assert.equal(wordCount(""), 0);
  assert.equal(wordCount(null), 0);
});
