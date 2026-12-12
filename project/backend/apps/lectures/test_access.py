"""Who can see which lecture.

The rule: a lecture, and everything hung off it (transcript, recording, chat,
notes, quizzes), belongs to the account that uploaded it. Anyone else gets
404, exactly as if it did not exist, so nobody can even confirm that an id is
real. These tests walk every lecture route as a second signed-in user.

If you add a route under /api/lectures/<lecture_id>/..., add it to ROUTES
below. RouteCoverageTests fails until you do, so a new endpoint cannot ship
without being checked against this rule.
"""
import uuid

from django.test import TestCase
from django.urls import get_resolver
from rest_framework.test import APIClient

from apps.chat.models import ChatMessage
from apps.common.authentication import SupabaseUser
from apps.notes.models import Notes
from apps.quiz.models import Quiz

from .models import Lecture

# (url name, HTTP method, builds the url kwargs from the lecture and its children)
ROUTES = [
    ("lecture-detail", "get", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-detail", "delete", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-transcript", "get", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-audio-link", "get", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-chat", "get", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-chat", "post", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-notes", "get", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-notes", "post", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-notes-export", "get", lambda ids: {"lecture_id": ids["lecture"], "notes_id": ids["notes"]}),
    ("lecture-quiz", "get", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-quiz", "post", lambda ids: {"lecture_id": ids["lecture"]}),
    ("lecture-quiz-export", "get", lambda ids: {"lecture_id": ids["lecture"], "quiz_id": ids["quiz"]}),
]

# Routes that are deliberately not login-protected, with the reason.
PUBLIC_ROUTES = {
    # Browsers cannot attach a login header to <audio>, so the owner first
    # fetches a short-lived signed link (lecture-audio-link, covered above).
    "lecture-audio": "authorised by a signed, expiring token",
    # The list only ever returns the caller's own rows; checked separately.
    "lecture-list-create": "scoped by owner in the query",
}


def as_user(user_id):
    client = APIClient()
    client.force_authenticate(user=SupabaseUser({"sub": str(user_id)}))
    return client


class AccessTestCase(TestCase):
    def setUp(self):
        self.alice = uuid.uuid4()
        self.bob = uuid.uuid4()
        self.lecture = Lecture.objects.create(
            owner_id=self.alice,
            title="Alice's lecture",
            original_filename="a.mp3",
            status=Lecture.STATUS_COMPLETED,
            transcript="private transcript text",
        )
        ChatMessage.objects.create(lecture=self.lecture, question="q", answer="private answer", sources=[])
        self.notes = Notes.objects.create(lecture=self.lecture, num_sections=0, num_key_terms=0, data={})
        self.quiz = Quiz.objects.create(lecture=self.lecture, num_mcq=0, num_short=0, num_long=0, data={})
        self.ids = {"lecture": self.lecture.lecture_id, "notes": self.notes.id, "quiz": self.quiz.id}

    def url(self, name, build):
        from django.urls import reverse

        return reverse(name, kwargs=build(self.ids))


class OtherUsersGetNotFoundTests(AccessTestCase):
    def test_every_lecture_route_is_404_for_a_different_signed_in_user(self):
        bob = as_user(self.bob)
        for name, method, build in ROUTES:
            with self.subTest(route=name, method=method):
                response = getattr(bob, method)(self.url(name, build), {}, format="json")
                self.assertEqual(response.status_code, 404, response.content)

    def test_the_owner_is_not_locked_out_of_the_same_routes(self):
        alice = as_user(self.alice)
        for name, method, build in ROUTES:
            if method != "get" or name == "lecture-audio-link":  # the recording file is not set up here
                continue
            with self.subTest(route=name):
                response = alice.get(self.url(name, build))
                self.assertEqual(response.status_code, 200, response.content)

    def test_a_404_does_not_reveal_whether_the_lecture_exists(self):
        bob = as_user(self.bob)
        real = bob.get(f"/api/lectures/{self.lecture.lecture_id}/")
        made_up = bob.get("/api/lectures/doesnotexist1/")
        self.assertEqual(real.status_code, made_up.status_code)
        self.assertEqual(real.json(), made_up.json())

    def test_the_other_users_content_never_appears_in_a_response(self):
        bob = as_user(self.bob)
        for name, method, build in ROUTES:
            body = getattr(bob, method)(self.url(name, build), {}, format="json").content.decode()
            self.assertNotIn("private transcript text", body)
            self.assertNotIn("private answer", body)
            self.assertNotIn("Alice's lecture", body)


class OtherUsersCannotChangeThingsTests(AccessTestCase):
    def test_deleting_someone_elses_lecture_does_nothing(self):
        as_user(self.bob).delete(f"/api/lectures/{self.lecture.lecture_id}/")
        self.assertTrue(Lecture.objects.filter(lecture_id=self.lecture.lecture_id).exists())
        self.assertEqual(self.lecture.notes_generations.count(), 1)

    def test_the_library_lists_only_your_own_lectures(self):
        Lecture.objects.create(owner_id=self.bob, title="Bob's lecture", original_filename="b.mp3")
        titles = [row["title"] for row in as_user(self.bob).get("/api/lectures/").json()]
        self.assertEqual(titles, ["Bob's lecture"])

    def test_a_new_account_sees_an_empty_library(self):
        self.assertEqual(as_user(uuid.uuid4()).get("/api/lectures/").json(), [])


class UnownedAndAnonymousTests(AccessTestCase):
    def test_anonymous_requests_are_refused_on_every_protected_route(self):
        anonymous = APIClient()
        for name, method, build in ROUTES:
            with self.subTest(route=name, method=method):
                response = getattr(anonymous, method)(self.url(name, build), {}, format="json")
                self.assertIn(response.status_code, (401, 403))

    def test_old_lectures_with_no_owner_are_visible_to_nobody(self):
        orphan = Lecture.objects.create(owner_id=None, title="Old", original_filename="o.mp3")
        for user in (self.alice, self.bob):
            self.assertEqual(as_user(user).get(f"/api/lectures/{orphan.lecture_id}/").status_code, 404)

    def test_a_recording_link_for_one_lecture_does_not_open_another(self):
        from .services import make_audio_token

        other = Lecture.objects.create(owner_id=self.bob, title="Bob", original_filename="b.mp3")
        token = make_audio_token(self.lecture.lecture_id)
        response = APIClient().get(f"/api/lectures/{other.lecture_id}/audio/", {"token": token})
        self.assertEqual(response.status_code, 403)


class RouteCoverageTests(TestCase):
    """Fails when a lecture route exists that this file does not check."""

    def lecture_route_names(self):
        names = set()

        def walk(patterns):
            for entry in patterns:
                if hasattr(entry, "url_patterns"):
                    walk(entry.url_patterns)
                elif entry.name and "lecture_id" in entry.pattern.regex.pattern:
                    names.add(entry.name)
                elif entry.name == "lecture-list-create":
                    names.add(entry.name)

        walk(get_resolver().url_patterns)
        return names

    def test_every_lecture_route_is_either_checked_or_explicitly_public(self):
        known = {name for name, _, _ in ROUTES} | set(PUBLIC_ROUTES)
        unchecked = self.lecture_route_names() - known
        self.assertEqual(
            unchecked,
            set(),
            f"New lecture route(s) {sorted(unchecked)} are not covered by apps/lectures/test_access.py. "
            "Add them to ROUTES (or PUBLIC_ROUTES with a reason).",
        )
