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
