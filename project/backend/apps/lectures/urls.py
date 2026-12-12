from django.urls import path

from .views import (
    LectureAudioLinkView,
    LectureAudioView,
    LectureDetailView,
    LectureListCreateView,
    LectureTranscriptView,
)

urlpatterns = [
    path("", LectureListCreateView.as_view(), name="lecture-list-create"),
    path("<str:lecture_id>/", LectureDetailView.as_view(), name="lecture-detail"),
    path("<str:lecture_id>/transcript/", LectureTranscriptView.as_view(), name="lecture-transcript"),
    path("<str:lecture_id>/audio-link/", LectureAudioLinkView.as_view(), name="lecture-audio-link"),
    path("<str:lecture_id>/audio/", LectureAudioView.as_view(), name="lecture-audio"),
]
