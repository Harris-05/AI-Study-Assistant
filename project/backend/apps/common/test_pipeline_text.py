"""Tests for the parts of the pipeline that shape transcript text and LLM settings.

No network, no API keys: these are pure functions.
"""
import re

from unittest import mock

from django.test import SimpleTestCase

from apps.common.pipeline_bridge import cleaner, pipeline_config, readability

SENTENCE = "یہ ایک سادہ سی بات ہے جو ہم سب کو سمجھنی چاہیے۔ "
VERSE = "وَمَا تُنفِقُوا مِنْ خَيْرٍ يُوَفَّ إِلَيْكُمْ"
NO_SPACE = re.compile(r"\s+")


def squash(text):
    return NO_SPACE.sub("", text)


class LongParagraphTests(SimpleTestCase):
    def test_a_long_paragraph_is_split_into_readable_pieces(self):
        text = (SENTENCE * 60).strip()

        paragraphs = readability.format_readable(text, "urdu").split("\n\n")

        self.assertGreater(len(paragraphs), 2)
        self.assertTrue(all(len(p) <= readability.MAX_PARAGRAPH_CHARS for p in paragraphs))

    def test_splitting_never_loses_or_changes_words(self):
        text = (SENTENCE * 60).strip()

        result = readability.format_readable(text, "urdu")

        self.assertEqual(squash(result), squash(text))

    def test_every_split_happens_after_a_full_stop(self):
        text = (SENTENCE * 60).strip()

        paragraphs = readability.format_readable(text, "urdu").split("\n\n")

        self.assertTrue(all(p.endswith("۔") for p in paragraphs))

    def test_short_paragraphs_are_left_alone(self):
        text = f"{SENTENCE.strip()}\n\n{SENTENCE.strip()}"

        self.assertEqual(readability.format_readable(text, "urdu"), text)

    def test_one_very_long_sentence_is_not_cut_in_the_middle(self):
        sentence = "لفظ " * 600 + "۔"

        result = readability.format_readable(sentence, "urdu")

        self.assertEqual(result, sentence)

    def test_question_marks_also_end_a_piece(self):
        text = ("کیا آپ سمجھ گئے؟ " * 120).strip()

        paragraphs = readability.format_readable(text, "urdu").split("\n\n")

        self.assertGreater(len(paragraphs), 1)
        self.assertTrue(all(p.endswith("؟") for p in paragraphs))

    def test_empty_text_stays_empty(self):
        self.assertEqual(readability.format_readable("", "urdu"), "")


class ArabicVerseTests(SimpleTestCase):
    def test_a_verse_gets_its_own_paragraph(self):
        text = f"اللہ نے فرمایا {VERSE} اور جو بھی تم خرچ کرو گے وہ واپس ملے گا۔"

        paragraphs = readability.format_readable(text, "urdu").split("\n\n")

        self.assertEqual(
            paragraphs,
            ["اللہ نے فرمایا", VERSE, "اور جو بھی تم خرچ کرو گے وہ واپس ملے گا۔"],
        )

    def test_a_verse_at_the_start_or_end_works(self):
        self.assertEqual(readability.format_readable(f"{VERSE} پورا واپس ملے گا", "urdu").split("\n\n"),
                         [VERSE, "پورا واپس ملے گا"])
        self.assertEqual(readability.format_readable(f"اللہ نے فرمایا {VERSE}", "urdu").split("\n\n"),
                         ["اللہ نے فرمایا", VERSE])

    def test_a_verse_is_not_split_even_when_it_is_long(self):
        long_verse = " ".join([VERSE] * 30)

        paragraphs = readability.format_readable(f"پھر فرمایا {long_verse} ترجمہ", "urdu").split("\n\n")

        self.assertIn(long_verse, paragraphs)

    def test_two_separate_verses_each_get_a_paragraph(self):
        text = f"پہلی آیت {VERSE} ترجمہ ایک پھر دوسری آیت {VERSE} ترجمہ دو"

        paragraphs = readability.format_readable(text, "urdu").split("\n\n")

        self.assertEqual(paragraphs.count(VERSE), 2)

    def test_a_verse_ends_at_its_full_stop_even_if_the_next_word_has_diacritics(self):
        text = "اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ۔ اِهْدِنَا کا مطلب ہے ہمیں دکھا"

        self.assertEqual(
            readability.format_readable(text, "urdu").split("\n\n"),
            ["اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ۔", "اِهْدِنَا کا مطلب ہے ہمیں دکھا"],
        )

    def test_two_verses_in_a_row_stay_together(self):
        text = f"{VERSE}۔ {VERSE}۔ پھر ترجمہ"

        self.assertEqual(
            readability.format_readable(text, "urdu").split("\n\n"),
            [f"{VERSE}۔ {VERSE}۔", "پھر ترجمہ"],
        )

    def test_urdu_with_a_single_dagger_alif_is_not_mistaken_for_a_verse(self):
        text = "سورۃ طٰہ میں آتا ہے کہ اللہ تعالیٰ نے فرمایا۔"

        self.assertEqual(readability.format_readable(text, "urdu"), text)

    def test_a_short_arabic_phrase_stays_inline(self):
        text = "اللہ تعالیٰ کا فرمان ہے سُبْحَانَ اللَّهِ اور پھر آگے بات۔"

        self.assertEqual(readability.format_readable(text, "urdu"), text)

    def test_verse_text_is_never_changed(self):
        verse_with_arabic_letters = "إِنَّ الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ"
        text = f"فرمایا {verse_with_arabic_letters} اور ایمان والے۔"

        result = readability.format_readable(text, "urdu")

        self.assertIn(verse_with_arabic_letters, result.split("\n\n"))


class UrduSpellingTests(SimpleTestCase):
    def test_laaye_is_written_one_way(self):
        self.assertEqual(
            readability.format_readable("یہ آپ کے لئے ہے اور ان کے لیے بھی۔", "urdu"),
            "یہ آپ کے لیے ہے اور ان کے لیے بھی۔",
        )

    def test_only_whole_words_are_changed(self):
        self.assertEqual(readability.format_readable("کلئے بات", "urdu"), "کلئے بات")

    def test_arabic_form_letters_become_urdu_letters_in_urdu_text(self):
        self.assertEqual(readability.format_readable("كيا آپ ٹھيك ہیں", "urdu"), "کیا آپ ٹھیک ہیں")

    def test_spelling_is_left_alone_inside_a_verse(self):
        text = f"فرمایا {VERSE} ترجمہ"

        self.assertIn(VERSE, readability.format_readable(text, "urdu").split("\n\n"))

    def test_a_short_arabic_quote_inside_urdu_keeps_its_arabic_letters(self):
        text = "پھر فرمایا يُوَفَّ إِلَيْكُمْ اور كيا ہوگا"

        self.assertEqual(
            readability.format_readable(text, "urdu"),
            "پھر فرمایا يُوَفَّ إِلَيْكُمْ اور کیا ہوگا",
        )

    def test_other_output_languages_keep_their_spelling(self):
        text = "یہ آپ کے لئے ہے۔"

        self.assertEqual(readability.format_readable(text, "english"), text)

    def test_formatting_twice_gives_the_same_result(self):
        text = f"آپ کے لئے {VERSE} ترجمہ۔ " + (SENTENCE * 60)

        once = readability.format_readable(text, "urdu")

        self.assertEqual(readability.format_readable(once, "urdu"), once)


class LlmSettingsTests(SimpleTestCase):
    def test_older_models_keep_their_temperature(self):
        self.assertEqual(
            pipeline_config.llm_kwargs(0.2, model="gpt-4o-mini"),
            {"temperature": 0.2},
        )

    def test_newer_models_get_no_temperature_because_they_reject_it(self):
        for model in ("gpt-6-luna", "gpt-5.4-mini", "o3-mini"):
            with self.subTest(model=model):
                self.assertNotIn("temperature", pipeline_config.llm_kwargs(0.2, model=model))

    def test_newer_models_get_a_reasoning_effort(self):
        kwargs = pipeline_config.llm_kwargs(0.2, model="gpt-6-luna")

        self.assertEqual(kwargs["reasoning_effort"], pipeline_config.LLM_REASONING_EFFORT)

    def test_older_models_get_no_reasoning_effort(self):
        self.assertNotIn("reasoning_effort", pipeline_config.llm_kwargs(0.2, model="gpt-4o-mini"))


class FakeChain:
    """Stands in for the LLM: returns the chunk it was given, unchanged."""

    def invoke(self, inputs):
        return inputs["chunk"]


class CleanerChunkingTests(SimpleTestCase):
    # Raw speech-to-text has no punctuation, so there are no sentence ends to cut at.
    RAW = " ".join(f"لفظ{i}" for i in range(2000))

    def test_chunks_cover_the_text_exactly_once_without_overlap(self):
        chunks = cleaner.chunk_text(self.RAW, 6000, 0)

        self.assertEqual(" ".join(c.strip() for c in chunks).split(), self.RAW.split())

    def test_chunks_are_never_cut_in_the_middle_of_a_word(self):
        chunks = cleaner.chunk_text(self.RAW, 6000, 0)

        words = set(self.RAW.split())
        self.assertTrue(all(w in words for c in chunks for w in c.split()))

    def test_chunks_stay_within_the_size_limit(self):
        self.assertTrue(all(len(c) <= 6000 for c in cleaner.chunk_text(self.RAW, 6000, 0)))

    def test_cleaning_does_not_repeat_text_at_chunk_boundaries(self):
        with (
            mock.patch.object(cleaner, "_build_chain", return_value=FakeChain()),
            mock.patch.object(pipeline_config, "CLEAN_CHUNK_OVERLAP", 500),
        ):
            result = cleaner.clean_transcript(self.RAW, output_language="mixed")

        self.assertEqual(result.split(), self.RAW.split())

    def test_the_language_enforcement_pass_does_not_repeat_text_either(self):
        with (
            mock.patch.object(cleaner, "_build_enforce_chain", return_value=FakeChain()),
            mock.patch.object(pipeline_config, "CLEAN_CHUNK_OVERLAP", 500),
        ):
            result = cleaner._enforce_output_language(self.RAW, "urdu")

        self.assertEqual(result.split(), self.RAW.split())
