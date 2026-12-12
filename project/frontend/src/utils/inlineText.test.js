import test from "node:test";
import assert from "node:assert/strict";
import { splitScripts } from "./urdu.js";
import { tokenizeInline, toBlocks } from "./inlineText.js";

const plain = (text) => [{ text, kind: "plain" }];
const shape = (blocks) => blocks.map((b) => [b.script, b.runs.map((r) => r.text).join("")]);

test("digits written in Arabic-Indic numerals do not make an Arabic run", () => {
  assert.deepEqual(splitScripts("page ١٢٣ end"), [{ text: "page ١٢٣ end", script: "latin" }]);
});

test("Arabic words next to Arabic-Indic digits stay one Arabic run", () => {
  const runs = splitScripts("see آية ١٢٣ now");
  assert.deepEqual(runs.map((r) => r.script), ["latin", "arabic", "latin"]);
  assert.equal(runs[1].text, "آية ١٢٣");
});

test("inline markup is split into kinds", () => {
  assert.deepEqual(tokenizeInline("a **b** c *d* `e`"), [
    { text: "a ", kind: "plain" },
    { text: "b", kind: "strong" },
    { text: " c ", kind: "plain" },
    { text: "d", kind: "em" },
    { text: " ", kind: "plain" },
    { text: "e", kind: "code" },
  ]);
});

test("text without markup is one plain token", () => {
  assert.deepEqual(tokenizeInline("A & B < C"), plain("A & B < C"));
});

test("English and Arabic go on separate blocks in order", () => {
  const blocks = toBlocks(plain("وَمِنَ النَّاسِ — and among the people; مِنَ means from."));
  assert.deepEqual(shape(blocks), [
    ["arabic", "وَمِنَ النَّاسِ"],
    ["latin", "— and among the people;"],
    ["arabic", "مِنَ"],
    ["latin", "means from."],
  ]);
});

test("a full stop between two Arabic phrases joins the first one", () => {
  const blocks = toBlocks(plain("فأعوذ بالله. رب اشرح لي"));
  assert.deepEqual(shape(blocks), [
    ["arabic", "فأعوذ بالله."],
    ["arabic", "رب اشرح لي"],
  ]);
});

test("Arabic that ends a sentence keeps the stop that follows it", () => {
  const blocks = toBlocks(plain("Say الحمد لله. Then go."));
  assert.deepEqual(shape(blocks), [
    ["latin", "Say"],
    ["arabic", "الحمد لله."],
    ["latin", "Then go."],
  ]);
});

test("a comma or colon after Arabic stays with it, but a dash starts the English", () => {
  assert.deepEqual(shape(toBlocks(plain("قال الله: and he said"))), [
    ["arabic", "قال الله:"],
    ["latin", "and he said"],
  ]);
  assert.deepEqual(shape(toBlocks(plain("النَّاسِ — and people"))), [
    ["arabic", "النَّاسِ"],
    ["latin", "— and people"],
  ]);
});

test("a bold Arabic phrase stays bold and does not leave stray marks", () => {
  const blocks = toBlocks(tokenizeInline("The word **الحمد لله** means praise."));
  assert.deepEqual(shape(blocks), [
    ["latin", "The word"],
    ["arabic", "الحمد لله"],
    ["latin", "means praise."],
  ]);
  assert.equal(blocks[1].runs[0].kind, "strong");
});

test("a block records whether its Arabic-script text is Urdu", () => {
  const [a] = toBlocks(plain("فأعوذ بالله"));
  const [u] = toBlocks(plain("یہ ایک بات ہے"));
  assert.equal(a.urdu, false);
  assert.equal(u.urdu, true);
});

test("English only is one block", () => {
  assert.deepEqual(shape(toBlocks(plain("Just English here."))), [["latin", "Just English here."]]);
});

test("empty text has no blocks", () => {
  assert.deepEqual(toBlocks(plain("")), []);
});
