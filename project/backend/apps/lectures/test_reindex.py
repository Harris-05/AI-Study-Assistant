"""Tests for rebuilding a lecture's search index.

The Chroma index lives on local disk, which hosts such as Render's free tier
wipe on every restart. The transcript survives in the database, so the index
must come back from it on demand.

Chroma and the chunker are real here. Only the paid APIs are replaced:
Gemini embeddings and the LLM calls.
"""
import threading
import time
import uuid
from unittest import mock

from django.test import TestCase
from langchain_core.embeddings import DeterministicFakeEmbedding
from rest_framework.test import APIClient

from apps.common.authentication import SupabaseUser
from apps.common.pipeline_bridge import pipeline_chat, pipeline_quiz, vectorstore

from .models import Lecture
from .services import ensure_lecture_index

TRANSCRIPT = "\n\n".join(f"Paragraph {i}. " + "Photosynthesis turns light into sugar. " * 40 for i in range(8))


class CountingEmbedding(DeterministicFakeEmbedding):
    calls: int = 0
    delay: float = 0.0

    def embed_documents(self, texts):
        self.calls += 1
        time.sleep(self.delay)
        return super().embed_documents(texts)


class FakeEmbeddingsMixin:
    def setUp(self):
        super().setUp()
        self.embeddings = CountingEmbedding(size=16)
        patcher = mock.patch.object(vectorstore, "_get_embeddings", return_value=self.embeddings)
        patcher.start()
        self.addCleanup(patcher.stop)

    def make_lecture(self, transcript=TRANSCRIPT, owner_id=None):
        return Lecture.objects.create(
            owner_id=owner_id,
            title="Biology",
            original_filename="lecture.mp3",
            status=Lecture.STATUS_COMPLETED,
            transcript=transcript,
        )


class EnsureLectureIndexTests(FakeEmbeddingsMixin, TestCase):
    def test_rebuilds_a_missing_index_from_the_stored_transcript(self):
        lecture = self.make_lecture()

        ensure_lecture_index(lecture)

        chunks = vectorstore.get_all_chunks(lecture.lecture_id)
        self.assertGreater(len(chunks), 1)
        self.assertIn("Paragraph 0.", chunks[0].page_content)

    def test_leaves_an_existing_index_alone(self):
        lecture = self.make_lecture()
        ensure_lecture_index(lecture)

        ensure_lecture_index(lecture)

        self.assertEqual(self.embeddings.calls, 1)

    def test_does_nothing_without_a_transcript(self):
        lecture = self.make_lecture(transcript="")

        ensure_lecture_index(lecture)

        self.assertEqual(self.embeddings.calls, 0)

    def test_simultaneous_requests_build_the_index_only_once(self):
        lecture = self.make_lecture()
        self.embeddings.delay = 0.5
        threads = [threading.Thread(target=ensure_lecture_index, args=(lecture,)) for _ in range(3)]

        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        self.assertEqual(self.embeddings.calls, 1)


class IndexIsRebuiltBeforeUseTests(FakeEmbeddingsMixin, TestCase):
    def setUp(self):
        super().setUp()
        user_id = uuid.uuid4()
        self.lecture = self.make_lecture(owner_id=user_id)
        self.client = APIClient()
        self.client.force_authenticate(user=SupabaseUser({"sub": str(user_id)}))
        self.chunks_seen = None

    def url(self, suffix):
        return f"/api/lectures/{self.lecture.lecture_id}/{suffix}/"

    def record_chunks(self, result):
        def fake(lecture_id, *args, **kwargs):
            self.chunks_seen = len(vectorstore.get_all_chunks(lecture_id))
            return result

        return fake

    def test_chat_can_search_the_lecture_after_the_disk_was_wiped(self):
        with mock.patch.object(pipeline_chat, "ask", side_effect=self.record_chunks({"answer": "A", "sources": []})):
            response = self.client.post(self.url("chat"), {"question": "What is it?"}, format="json")

        self.assertEqual(response.status_code, 201, response.content)
        self.assertGreater(self.chunks_seen, 0)

    def test_quiz_can_read_the_lecture_after_the_disk_was_wiped(self):
        with mock.patch.object(pipeline_quiz, "generate_quiz", side_effect=self.record_chunks({"mcqs": []})):
            response = self.client.post(self.url("quiz"), {}, format="json")

        self.assertEqual(response.status_code, 201, response.content)
        self.assertGreater(self.chunks_seen, 0)

    def test_a_failed_rebuild_returns_the_usual_error_response(self):
        with (
            mock.patch.object(CountingEmbedding, "embed_documents", side_effect=RuntimeError("quota")),
            mock.patch.object(pipeline_chat, "ask", return_value={"answer": "A", "sources": []}),
        ):
            response = self.client.post(self.url("chat"), {"question": "What is it?"}, format="json")

        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.json()["error"]["code"], "chat_failed")
