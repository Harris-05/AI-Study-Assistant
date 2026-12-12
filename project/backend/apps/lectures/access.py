"""The one place that decides who may open a lecture.

A lecture, and everything attached to it (transcript, recording, chat,
notes, quizzes), belongs to the account that uploaded it. Every view looks
the lecture up through `get_owned_lecture`, so a lecture that belongs to
someone else, or to nobody, is answered with 404 exactly as if it did not
exist. Never look a lecture up by id alone in a view.
"""
from django.shortcuts import get_object_or_404

from .models import Lecture


def owned_lectures(request):
    """Every lecture the signed-in account owns."""
    return Lecture.objects.filter(owner_id=request.user.id)


def get_owned_lecture(request, lecture_id):
    """The lecture, or a 404 if it is missing or not owned by this account."""
    return get_object_or_404(owned_lectures(request), lecture_id=lecture_id)
