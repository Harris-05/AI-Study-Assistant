/* Small helpers for the transcript page and the audio player. */

const RATES = [0.75, 1, 1.25, 1.5, 2];
// Arabic vowel marks, dagger alif, tatweel and Quranic annotation marks.
const MARK = /[ً-ٰٟـۖ-ۭ]/;

/** "4:07", or "1:02:05" past an hour. Unknown or negative values read 0:00. */
export function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** The next playback speed in the cycle 1, 1.25, 1.5, 2, 0.75, 1. */
export function nextRate(rate) {
  const i = RATES.indexOf(rate);
  if (i === -1) return 1;
  return RATES[(i + 1) % RATES.length];
}

export const PLAYBACK_RATES = RATES;

/* Lower-cased text without vowel marks, plus where each kept character sat
   in the original, so a match can be highlighted in the original text. */
function fold(text) {
  let folded = "";
  const origin = [];
  for (let i = 0; i < text.length; i++) {
    if (MARK.test(text[i])) continue;
    for (const unit of text[i].toLowerCase()) {
      folded += unit;
      origin.push(i);
    }
  }
  return { folded, origin };
}

/** Splits text into pieces, marking the parts that match `query`. Matching
    ignores case and Arabic vowel marks, so "الله" finds "اللَّهَ". */
export function splitByQuery(text, query) {
  const needle = fold((query || "").trim()).folded;
  if (!needle) return [{ text, match: false }];

  const { folded, origin } = fold(text);
  const pieces = [];
  let cursor = 0;
  let from = 0;
  for (;;) {
    const at = folded.indexOf(needle, from);
    if (at === -1) break;
    const start = origin[at];
    let end = origin[at + needle.length - 1] + 1;
    while (end < text.length && MARK.test(text[end])) end++; // keep trailing marks
    if (start > cursor) pieces.push({ text: text.slice(cursor, start), match: false });
    pieces.push({ text: text.slice(start, end), match: true });
    cursor = end;
    from = at + needle.length;
  }
  if (cursor < text.length) pieces.push({ text: text.slice(cursor), match: false });
  return pieces.length ? pieces : [{ text, match: false }];
}

/** Total matches of `query` across paragraphs. */
export function countMatches(paragraphs, query) {
  if (!(query || "").trim()) return 0;
  return paragraphs.reduce((sum, p) => sum + splitByQuery(p, query).filter((piece) => piece.match).length, 0);
}

export function wordCount(text) {
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
}
