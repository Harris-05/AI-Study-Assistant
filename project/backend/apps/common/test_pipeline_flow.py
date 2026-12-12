"""The pipeline must run every new transcript through the readability pass,
both for the saved transcript and for what gets indexed for chat."""
import tempfile
import uuid
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase

from apps.common.pipeline_bridge import cleaner, pipeline_config, pipeline_main, transcriber, vectorstore

VERSE = "وَمَا تُنفِقُوا مِنْ خَيْرٍ يُوَفَّ إِلَيْكُمْ"
CLEANED = f"فرمایا {VERSE} اور ترجمہ یہ ہے کہ آپ کے لئے بہتر ہے۔"


class PipelineReadabilityTests(SimpleTestCase):
    def run_pipeline(self, output_language="urdu"):
        lecture_id = uuid.uuid4().hex[:12]
        with tempfile.TemporaryDirectory() as folder:
            audio = Path(folder) / "lecture.mp3"
            audio.write_bytes(b"not real audio")
            with (
                mock.patch.object(transcriber, "transcribe_audio", return_value={"text": "raw words"}),
                mock.patch.object(cleaner, "clean_transcript", return_value=CLEANED),
                mock.patch.object(vectorstore, "ingest_transcript", return_value=1) as ingest,
            ):
                path = pipeline_main.run_pipeline(str(audio), lecture_id=lecture_id, output_language=output_language)
        return Path(path).read_text(encoding="utf-8"), ingest.call_args.args[0]

    def test_the_saved_transcript_is_formatted(self):
        saved, _ = self.run_pipeline()

        self.assertEqual(saved.split("\n\n")[1], VERSE)
        self.assertIn("آپ کے لیے", saved)

    def test_the_text_indexed_for_chat_is_the_formatted_text(self):
        saved, indexed = self.run_pipeline()

        self.assertEqual(indexed, saved)

    def test_a_missing_output_language_uses_the_configured_default(self):
        with mock.patch.object(pipeline_config, "OUTPUT_LANGUAGE", "urdu"):
            saved, _ = self.run_pipeline(output_language=None)

        self.assertIn("آپ کے لیے", saved)
