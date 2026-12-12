import test from "node:test";
import assert from "node:assert/strict";
import { splitScripts, describeParagraph } from "./urdu.js";

const joined = (runs) => runs.map((r) => r.text).join("");

test("plain English is one run", () => {
  assert.deepEqual(splitScripts("Hello there."), [{ text: "Hello there.", script: "latin" }]);
});

test("an Arabic phrase inside English is its own run", () => {
  const runs = splitScripts("We say الحمد لله today.");
  assert.deepEqual(runs, [
    { text: "We say ", script: "latin" },
    { text: "الحمد لله", script: "arabic" },
    { text: " today.", script: "latin" },
  ]);
});

test("spaces and the Arabic comma between Arabic words stay in one run", () => {
  const runs = splitScripts("Read: بسم الله، الرحمن الرحيم. Done");
  assert.equal(runs.filter((r) => r.script === "arabic").length, 1);
  assert.equal(runs.find((r) => r.script === "arabic").text, "بسم الله، الرحمن الرحيم");
});

test("English between two Arabic phrases splits them", () => {
  const runs = splitScripts("وَمِنَ النَّاسِ — and among the people; يَقُولُ — say.");
  assert.deepEqual(
    runs.map((r) => r.script),
    ["arabic", "latin", "arabic", "latin"],
  );
  assert.equal(runs[0].text, "وَمِنَ النَّاسِ");
});

test("Arabic with vowel marks keeps its marks", () => {
  const runs = splitScripts("see اللَّهَ now");
  assert.equal(runs[1].text, "اللَّهَ");
});

test("runs always join back into the original text", () => {
  for (const t of [
    "السلام عليكم ورحمة الله وبركاته. We praise Him. فأعوذ بالله",
    "— but they deceive only themselves. وَمَا يَشْعُرُونَ — and they do not realize it.",
    "",
    "123 and ١٢٣ and abc",
  ]) {
    assert.equal(joined(splitScripts(t)), t);
  }
});

test("a mixed paragraph in an English lecture reads left to right", () => {
  const d = describeParagraph("وَمِنَ النَّاسِ — and among the people; مِنَ means from.", "english");
  assert.equal(d.dir, "ltr");
  assert.equal(d.cls, "mixed-text");
  assert.equal(d.runs, true);
});

test("a mixed paragraph that starts with Arabic still reads left to right when mostly English", () => {
  const d = describeParagraph("السلام عليكم. We praise Him and send blessings upon His noble Messenger. To proceed", "mixed");
  assert.equal(d.dir, "ltr");
  assert.equal(d.runs, true);
});

test("Urdu with an English word stays right to left with the Urdu font", () => {
  const d = describeParagraph("یہ ایک سادہ بات ہے اور اس میں lecture کا لفظ آیا ہے", "urdu");
  assert.equal(d.dir, "rtl");
  assert.equal(d.cls, "urdu-text");
  assert.equal(d.runs, true);
});

test("a short diacritised Arabic paragraph is a verse", () => {
  const d = describeParagraph("يُخَادِعُونَ اللَّهَ وَالَّذِينَ آمَنُوا", "english");
  assert.equal(d.cls, "arabic-verse");
  assert.equal(d.dir, "rtl");
  assert.equal(d.runs, false);
});

test("plain Arabic without Urdu letters gets the Arabic font, not Urdu", () => {
  const d = describeParagraph("فأعوذ بالله من الشيطان الرجيم", "english");
  assert.equal(d.cls, "arabic-text");
  assert.equal(d.dir, "rtl");
});

test("Urdu-only text keeps the Urdu font", () => {
  const d = describeParagraph("یہ ایک سادہ بات ہے", "urdu");
  assert.equal(d.cls, "urdu-text");
  assert.equal(d.dir, "rtl");
});

test("plain English has no special styling", () => {
  const d = describeParagraph("In the previous lesson, we covered verses 8 to 16.", "english");
  assert.deepEqual(d, { dir: "ltr", cls: "", runs: false });
});

test("empty text is plain", () => {
  assert.deepEqual(describeParagraph("", "english"), { dir: "ltr", cls: "", runs: false });
});
