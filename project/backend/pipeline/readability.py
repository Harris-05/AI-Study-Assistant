"""
Final formatting pass that makes a cleaned transcript easier to read.

Pure text rules, no LLM: they are cheap, repeatable and can be tested.

1. Quran verses and other diacritised Arabic get a paragraph of their own,
   so they don't run into the Urdu translation around them.
2. Very long paragraphs are split at sentence ends.
3. Urdu spelling is made consistent (outside verses).

Nothing here adds, removes or reorders words.
"""
import re

# Paragraphs longer than this are split. A split paragraph is filled up to
# about TARGET_PARAGRAPH_CHARS before starting the next one.
MAX_PARAGRAPH_CHARS = 900
TARGET_PARAGRAPH_CHARS = 600

# A run of this many diacritised words is treated as a verse. Two is common in
# ordinary speech ("SubhanAllah"), so it stays inline.
MIN_VERSE_WORDS = 3

# Fathatan .. sukun. Deliberately excludes the dagger alif (U+0670), which
# ordinary Urdu words use ("taala", "Taha").
_DIACRITICS = frozenset("ًٌٍَُِّْ")

_SENTENCE_ENDS = ("۔", "؟", "!", "?", ".")
_SENTENCE_END = re.compile(r"(?<=[۔؟!?.])\s+")

# Whole word only: not preceded or followed by another Arabic-script letter.
_LAAYE = re.compile(r"(?<![؀-ۿ])لئے(?![؀-ۿ])")
_ARABIC_TO_URDU_LETTERS = str.maketrans({"ي": "ی", "ك": "ک"})


def _has_diacritics(word: str) -> bool:
    return any(ch in _DIACRITICS for ch in word)


def _split_verses(paragraph: str) -> list[tuple[bool, str]]:
    """Split a paragraph into [(is_verse, text), ...] in reading order."""
    words = paragraph.split()
    marked = [_has_diacritics(w) for w in words]

    # A single plain word between two diacritised words belongs to the verse.
    # Only the first and last positions can never be filled in this way.
    in_verse = list(marked)
    for i in range(1, len(words) - 1):
        if not marked[i] and marked[i - 1] and marked[i + 1]:
            in_verse[i] = True

    # Group consecutive words that are (or are not) inside a candidate verse run.
    # A verse run ends at a full stop, so a diacritised Urdu word that starts the
    # next sentence is not swallowed into the verse before it.
    groups: list[tuple[bool, list[int]]] = []
    for i, word in enumerate(words):
        starts_new = not groups or groups[-1][0] != in_verse[i]
        if in_verse[i] and groups and groups[-1][0] and words[groups[-1][1][-1]].endswith(_SENTENCE_ENDS):
            starts_new = True
        if starts_new:
            groups.append((in_verse[i], [i]))
        else:
            groups[-1][1].append(i)

    segments: list[tuple[bool, str]] = []
    for candidate, indexes in groups:
        run = " ".join(words[i] for i in indexes)
        is_verse = candidate and sum(marked[i] for i in indexes) >= MIN_VERSE_WORDS
        if segments and segments[-1][0] == is_verse:
            segments[-1] = (is_verse, segments[-1][1] + " " + run)
        else:
            segments.append((is_verse, run))
    return segments


def _split_long(text: str) -> list[str]:
    """Break text longer than MAX_PARAGRAPH_CHARS at sentence ends."""
    if len(text) <= MAX_PARAGRAPH_CHARS:
        return [text]

    pieces: list[str] = []
    current = ""
    for sentence in _SENTENCE_END.split(text):
        if not current:
            current = sentence
        elif len(current) < TARGET_PARAGRAPH_CHARS and len(current) + 1 + len(sentence) <= MAX_PARAGRAPH_CHARS:
            current = f"{current} {sentence}"
        else:
            pieces.append(current)
            current = sentence
    if current:
        pieces.append(current)
    return pieces


def _fix_urdu_spelling(text: str) -> str:
    # Words carrying Arabic diacritics are quoted Arabic: leave them exactly as is.
    text = re.sub(
        r"\S+",
        lambda m: m.group() if _has_diacritics(m.group()) else m.group().translate(_ARABIC_TO_URDU_LETTERS),
        text,
    )
    return _LAAYE.sub("لیے", text)


def format_readable(text: str, output_language: str | None) -> str:
    """Return `text` laid out for easy reading. See the module docstring."""
    fix_spelling = output_language == "urdu"
    out: list[str] = []

    for paragraph in text.split("\n\n"):
        segments = _split_verses(paragraph) if _has_diacritics(paragraph) else [(False, paragraph)]

        for is_verse, segment in segments:
            if is_verse:
                out.append(segment)
                continue
            if fix_spelling:
                segment = _fix_urdu_spelling(segment)
            out.extend(_split_long(segment))

    return "\n\n".join(out)
