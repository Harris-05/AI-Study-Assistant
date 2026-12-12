"""Tests for playing a lecture's original recording in the browser.

A browser <audio> element cannot send the Authorization header, so the
frontend first asks (with its login) for a short-lived signed link, then
points the player at that link. The stream endpoint accepts the signed token
instead of a login and supports Range requests so seeking works.
"""
import time
import uuid
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from apps.common.authentication import SupabaseUser

from .models import Lecture
from .services import make_audio_token

AUDIO_BYTES = bytes(range(256)) * 4  # 1024 bytes, every byte value present


class AudioTestCase(TestCase):
    def setUp(self):
        self.owner = uuid.uuid4()
        self.lecture = self.make_lecture(owner_id=self.owner, filename="talk.mp3")
        self.client = APIClient()
        self.client.force_authenticate(user=SupabaseUser({"sub": str(self.owner)}))

    def make_lecture(self, owner_id, filename, content=AUDIO_BYTES, write=True):
        lecture = Lecture.objects.create(
            owner_id=owner_id,
            title="Biology",
            original_filename=filename,
            status=Lecture.STATUS_COMPLETED,
        )
        folder = settings.UPLOADS_DIR / lecture.lecture_id
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / filename
        if write:
            path.write_bytes(content)
        lecture.stored_file_path = str(path)
        lecture.save()
        self.addCleanup(lambda: path.unlink(missing_ok=True))
        return lecture

    def token(self, lecture=None):
        return make_audio_token((lecture or self.lecture).lecture_id)

    def stream(self, token=None, lecture=None, **headers):
        lecture = lecture or self.lecture
        token = self.token(lecture) if token is None else token
        return APIClient().get(f"/api/lectures/{lecture.lecture_id}/audio/", {"token": token}, **headers)


class AudioLinkTests(AudioTestCase):
    def link_url(self, lecture=None):
        return f"/api/lectures/{(lecture or self.lecture).lecture_id}/audio-link/"

    def test_requires_login(self):
        res = APIClient().get(self.link_url())
        self.assertIn(res.status_code, (401, 403))

    def test_owner_gets_a_signed_link_that_plays(self):
        res = self.client.get(self.link_url())
        self.assertEqual(res.status_code, 200)
        url = res.json()["url"]
        self.assertTrue(url.startswith(f"/api/lectures/{self.lecture.lecture_id}/audio/?token="))
        self.assertEqual(APIClient().get(url).status_code, 200)

    def test_someone_elses_lecture_is_not_found(self):
        other = self.make_lecture(owner_id=uuid.uuid4(), filename="other.mp3")
        self.assertEqual(self.client.get(self.link_url(other)).status_code, 404)

    def test_missing_file_says_audio_is_unavailable(self):
        gone = self.make_lecture(owner_id=self.owner, filename="gone.mp3", write=False)
        res = self.client.get(self.link_url(gone))
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json()["error"]["code"], "audio_unavailable")

    def test_a_stored_path_outside_the_uploads_folder_is_never_served(self):
        outside = Path(settings.MEDIA_ROOT) / "secret.txt"
        outside.write_bytes(b"secret")
        self.addCleanup(lambda: outside.unlink(missing_ok=True))
        self.lecture.stored_file_path = str(outside)
        self.lecture.save()
        res = self.client.get(self.link_url())
        self.assertEqual(res.status_code, 404)
        self.assertEqual(self.stream().status_code, 404)


class AudioStreamTests(AudioTestCase):
    def body(self, res):
        return b"".join(res.streaming_content)

    def test_whole_file_with_audio_type_and_range_support(self):
        res = self.stream()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "audio/mpeg")
        self.assertEqual(res["Accept-Ranges"], "bytes")
        self.assertEqual(res["Content-Length"], str(len(AUDIO_BYTES)))
        self.assertEqual(self.body(res), AUDIO_BYTES)

    def test_byte_range_returns_partial_content(self):
        res = self.stream(HTTP_RANGE="bytes=10-19")
        self.assertEqual(res.status_code, 206)
        self.assertEqual(res["Content-Range"], f"bytes 10-19/{len(AUDIO_BYTES)}")
        self.assertEqual(res["Content-Length"], "10")
        self.assertEqual(self.body(res), AUDIO_BYTES[10:20])

    def test_open_ended_range_runs_to_the_end(self):
        res = self.stream(HTTP_RANGE="bytes=1000-")
        self.assertEqual(res.status_code, 206)
        self.assertEqual(self.body(res), AUDIO_BYTES[1000:])

    def test_suffix_range_returns_the_last_bytes(self):
        res = self.stream(HTTP_RANGE="bytes=-24")
        self.assertEqual(res.status_code, 206)
        self.assertEqual(self.body(res), AUDIO_BYTES[-24:])

    def test_range_past_the_end_is_clamped(self):
        res = self.stream(HTTP_RANGE="bytes=1000-99999")
        self.assertEqual(res.status_code, 206)
        self.assertEqual(res["Content-Range"], f"bytes 1000-1023/{len(AUDIO_BYTES)}")

    def test_range_starting_past_the_end_is_not_satisfiable(self):
        res = self.stream(HTTP_RANGE="bytes=5000-6000")
        self.assertEqual(res.status_code, 416)
        self.assertEqual(res["Content-Range"], f"bytes */{len(AUDIO_BYTES)}")

    def test_unreadable_range_header_serves_the_whole_file(self):
        res = self.stream(HTTP_RANGE="items=1-2")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.body(res), AUDIO_BYTES)

    def test_no_token_is_refused(self):
        res = APIClient().get(f"/api/lectures/{self.lecture.lecture_id}/audio/")
        self.assertEqual(res.status_code, 403)

    def test_garbage_token_is_refused(self):
        self.assertEqual(self.stream(token="not-a-token").status_code, 403)

    def test_token_for_another_lecture_is_refused(self):
        other = self.make_lecture(owner_id=self.owner, filename="b.mp3")
        self.assertEqual(self.stream(token=self.token(other)).status_code, 403)

    def test_expired_token_is_refused(self):
        token = self.token()
        with mock.patch("django.core.signing.time.time", return_value=time.time() + 24 * 3600):
            self.assertEqual(self.stream(token=token).status_code, 403)

    def test_video_container_is_served_with_its_own_type(self):
        video = self.make_lecture(owner_id=self.owner, filename="clip.mp4")
        self.assertEqual(self.stream(lecture=video)["Content-Type"], "video/mp4")
