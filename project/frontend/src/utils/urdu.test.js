import test from "node:test";
import assert from "node:assert/strict";
import { isUrdu, isVerse, textClass } from "./urdu.js";

const VERSE = "وَمَا تُنفِقُوا مِنْ خَيْرٍ يُوَفَّ إِلَيْكُمْ";
const URDU = "یہ ایک سادہ سی بات ہے جو ہم سب کو سمجھنی چاہیے۔";

test("Urdu text is recognised as Urdu", () => {
  assert.equal(isUrdu(URDU), true);
});

test("English text is not Urdu", () => {
  assert.equal(isUrdu("What are the main points of this lecture?"), false);
});

test("Urdu with a few English words is still Urdu", () => {
  assert.equal(isUrdu("آپ inheritance کے concept کو سمجھیں"), true);
});

test("English with one Urdu word is not Urdu", () => {
  assert.equal(isUrdu("The word for hope in Urdu is امید and it is common"), false);
});

test("empty, missing and number-only text is not Urdu", () => {
  assert.equal(isUrdu(""), false);
  assert.equal(isUrdu(undefined), false);
  assert.equal(isUrdu("123 456"), false);
});

test("a paragraph of diacritised Arabic is a verse", () => {
  assert.equal(isVerse(VERSE), true);
});

test("a verse wrapped in quotation marks or guillemets is still a verse", () => {
  assert.equal(isVerse(`«${VERSE}»،`), true);
  assert.equal(isVerse(`"${VERSE}"`), true);
});

test("Urdu with one short Arabic phrase inside is not a verse", () => {
  assert.equal(isVerse(`${URDU} ${URDU} سُبْحَانَ اللَّهِ ${URDU}`), false);
});

test("ordinary Urdu with dagger alif is not a verse", () => {
  assert.equal(isVerse("سورۃ طٰہ میں آتا ہے کہ اللہ تعالیٰ نے فرمایا۔"), false);
});

test("a long paragraph is never treated as a verse block", () => {
  assert.equal(isVerse(Array(40).fill(VERSE).join(" ")), false);
});

test("textClass picks the right style", () => {
  assert.equal(textClass(VERSE), "arabic-verse");
  assert.equal(textClass(URDU), "urdu-text");
  assert.equal(textClass("Hello there"), "");
});
