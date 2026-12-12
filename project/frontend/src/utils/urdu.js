/* Helpers for styling Urdu and Arabic text. The backend sends plain text with
   no language tags, so the script is detected from the characters. */

const ARABIC_LETTER = /[ؠ-يٮ-ۓۺ-ۿݐ-ݿ]/g;
const LATIN_LETTER = /[A-Za-z]/g;
// Fathatan .. sukun. Leaves out the dagger alif (U+0670), which ordinary
// Urdu words use ("taala", "Taha").
const DIACRITIC = /[ً-ْ]/;

const MIN_ARABIC_LETTERS = 3;
const MIN_ARABIC_SHARE = 0.4;
const MIN_VERSE_WORDS = 3;
const MIN_VERSE_SHARE = 0.6;
const MAX_VERSE_CHARS = 500;

function count(text, pattern) {
  return (text.match(pattern) || []).length;
}

/** True when the text is mostly Arabic-script (Urdu or Arabic) letters. */
export function isUrdu(text) {
  if (!text) return false;
  const arabic = count(text, ARABIC_LETTER);
  if (arabic < MIN_ARABIC_LETTERS) return false;
  const latin = count(text, LATIN_LETTER);
  return arabic / (arabic + latin) >= MIN_ARABIC_SHARE;
}

/** True for a short paragraph that is mostly diacritised Arabic, such as a
    Quran verse. Long paragraphs are ordinary text with a quotation inside. */
export function isVerse(text) {
  if (!text || text.length > MAX_VERSE_CHARS) return false;
  const words = text.split(/\s+/).filter((w) => /[؀-ۿ]/.test(w));
  const marked = words.filter((w) => DIACRITIC.test(w)).length;
  return marked >= MIN_VERSE_WORDS && marked / words.length >= MIN_VERSE_SHARE;
}

/** CSS class for a piece of lecture text: "arabic-verse", "urdu-text" or "". */
export function textClass(text) {
  if (isVerse(text)) return "arabic-verse";
  if (isUrdu(text)) return "urdu-text";
  return "";
}

/* ── Mixed English and Arabic-script text ─────────────────────
   Arabic script runs right to left and English left to right. When both sit
   in one paragraph, the browser picks a single direction for the whole line
   and the other language's words, punctuation and order get scrambled. The
   fix is to give each paragraph one clear direction and wrap every
   Arabic-script phrase in its own isolated run (see ScriptText). */

const ARABIC_CHARS = "\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF\\u200C\\u200D";
// One Arabic-script phrase: words separated only by spaces (the Arabic comma
// is itself in the block), so English between two phrases splits them.
const ARABIC_RUN = new RegExp(`([${ARABIC_CHARS}]+(?:[ \\u00A0]+[${ARABIC_CHARS}]+)*)`);
const ARABIC_LETTER_TEST = /[ؠ-يٮ-ۓۺ-ۿݐ-ݿ]/;
// Letters Urdu writes differently from Arabic. Their presence marks Urdu.
const URDU_LETTER = /[ٹڈڑںھہۃےۓکگچپژی]/;

/** Splits text into alternating runs: { text, script: "arabic" | "latin" }.
    Joining the runs gives back the original text. */
export function splitScripts(text) {
  if (!text) return [];
  const runs = [];
  for (const [i, part] of text.split(ARABIC_RUN).entries()) {
    if (part === "") continue;
    // A run of only digits or marks (such as page "١٢٣") is a number, not Arabic.
    const script = i % 2 === 1 && ARABIC_LETTER_TEST.test(part) ? "arabic" : "latin";
    const last = runs[runs.length - 1];
    if (last && last.script === script) last.text += part;
    else runs.push({ text: part, script });
  }
  return runs;
}

/** True when an Arabic-script run is Urdu rather than Arabic. */
export function isUrduRun(text) {
  return URDU_LETTER.test(text);
}

const MIXED_ARABIC_SHARE = 0.5;
const VERSE_MAX_LATIN_SHARE = 0.1;
const PLAIN = { dir: "ltr", cls: "", runs: false };

/** How to set a paragraph: its reading direction, its CSS class, and whether
    it needs its Arabic-script phrases wrapped in isolated runs.
    `outputLanguage` is the lecture's transcript language. */
export function describeParagraph(text, outputLanguage) {
  if (!text) return { ...PLAIN };
  const arabic = count(text, ARABIC_LETTER);
  if (arabic < MIN_ARABIC_LETTERS) return { ...PLAIN };

  const latin = count(text, LATIN_LETTER);
  const arabicShare = arabic / (arabic + latin);
  const urdu = URDU_LETTER.test(text);

  if (isVerse(text) && latin / (arabic + latin) < VERSE_MAX_LATIN_SHARE) {
    return { dir: "rtl", cls: "arabic-verse", runs: false };
  }
  if (latin === 0) {
    return { dir: "rtl", cls: urdu ? "urdu-text" : "arabic-text", runs: false };
  }
  if (outputLanguage === "english" || arabicShare < MIXED_ARABIC_SHARE) {
    return { dir: "ltr", cls: "mixed-text", runs: true };
  }
  return { dir: "rtl", cls: urdu ? "urdu-text" : "arabic-text", runs: true };
}
