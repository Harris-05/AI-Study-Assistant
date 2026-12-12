import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChatCircleText, FileText, ListChecks, Notepad, Trash, WarningCircle } from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import { useLectures } from "../context/LecturesContext.jsx";
import StatusBadge from "../components/StatusBadge";
import ErrorBanner from "../components/ErrorBanner";
import AudioPlayer from "../components/AudioPlayer.jsx";
import { removeLocalAudio } from "../utils/localAudio.js";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import MetaList from "../components/MetaList.jsx";
import WorkspaceTabs from "../components/layout/WorkspaceTabs.jsx";
import { formatDuration } from "../utils/lectureFormat.js";

const POLL_MS = 4000;

export default function LectureLayout() {
  const { lectureId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { refresh } = useLectures();
  const [lecture, setLecture] = useState(null);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLecture(null);
    setError("");
    setNotFound(false);
    api
      .getLecture(lectureId)
      .then(setLecture)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(err instanceof ApiError ? err.message : "Could not load lecture.");
      });
  }, [lectureId]);

  // While a lecture is still being processed, check on it so the page
  // opens by itself when it is ready.
  const status = lecture?.status;
  useEffect(() => {
    if (status !== "pending" && status !== "processing") return undefined;
    const id = setInterval(() => {
      api
        .getLecture(lectureId)
        .then((next) => {
          setLecture(next);
          if (next.status !== status) refresh().catch(() => {});
        })
        .catch(() => {});
    }, POLL_MS);
    return () => clearInterval(id);
  }, [status, lectureId, refresh]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.deleteLecture(lectureId);
      await removeLocalAudio(lectureId);
      await refresh(); // so the sidebar drops it immediately
      navigate("/app");
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof ApiError ? err.message : "Delete failed.");
      setDeleting(false);
    }
  };

  if (notFound) {
    return (
      <div className="workspace-page">
        <div className="page-col">
          <div className="empty-panel">
            <span className="empty-panel-icon">
              <WarningCircle size={26} />
            </span>
            <h2>Lecture not found</h2>
            <p>It may have been deleted, or the link may be wrong. You can only open lectures from your own account.</p>
            <Link to="/app" className="ws-btn ws-btn-primary">
              Back to lectures
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="workspace-page">
        <div className="page-col">
          <ErrorBanner message={error} />
          <Link to="/app" className="ws-btn ws-btn-quiet">
            Back to lectures
          </Link>
        </div>
      </div>
    );
  }

  if (!lecture) {
    return (
      <div className="workspace-lecture" aria-busy="true">
        <div className="lecture-head" aria-hidden="true">
          <div className="lecture-head-main">
            <span className="skeleton" style={{ width: "42%", height: 22 }} />
            <span className="skeleton" style={{ width: "26%", height: 13, marginTop: 10 }} />
          </div>
        </div>
      </div>
    );
  }

  const ready = lecture.status === "completed";
  const isChatTab = location.pathname.endsWith("/chat");
  const tabs = [
    { id: "transcript", label: "Transcript", to: `/app/lectures/${lectureId}/transcript`, icon: <FileText /> },
    { id: "notes", label: "Notes", to: `/app/lectures/${lectureId}/notes`, icon: <Notepad /> },
    { id: "quiz", label: "Quiz", to: `/app/lectures/${lectureId}/quiz`, icon: <ListChecks /> },
    { id: "chat", label: "Chat", to: `/app/lectures/${lectureId}/chat`, icon: <ChatCircleText /> },
  ];

  return (
    <div className="workspace-lecture">
      <header className="lecture-head">
        <div className="lecture-head-main">
          <div className="lecture-head-title">
            <h1 className="lecture-title" title={lecture.title}>
              {lecture.title}
            </h1>
            {!ready && <StatusBadge status={lecture.status} />}
          </div>
          <MetaList
            items={[
              lecture.course,
              lecture.instructor,
              lecture.semester,
              formatDuration(lecture.duration_seconds),
              ready && lecture.output_language ? `${lecture.output_language} transcript` : "",
            ]}
          />
        </div>
        <button
          type="button"
          className="icon-btn icon-btn-danger"
          onClick={() => setConfirmOpen(true)}
          aria-label="Delete lecture"
          title="Delete lecture"
        >
          <Trash />
        </button>
      </header>

      {lecture.status === "failed" && (
        <div className="status-panel status-panel-failed">
          <WarningCircle size={22} />
          <div>
            <h2>This lecture couldn't be processed</h2>
            <p>{lecture.error_message || "Processing failed."}</p>
            <p>Delete it and upload the file again. If it keeps failing, try a shorter recording.</p>
          </div>
        </div>
      )}

      {(lecture.status === "processing" || lecture.status === "pending") && (
        <div className="status-panel" role="status">
          <span className="mini-spinner mini-spinner-lg" aria-hidden="true" />
          <div>
            <h2>{lecture.status === "pending" ? "Waiting in the queue" : "Processing this lecture"}</h2>
            <p>Transcribing, cleaning and indexing the recording. This page opens by itself when it's ready.</p>
          </div>
        </div>
      )}

      {ready && (
        <>
          <div className="lecture-player">
            <AudioPlayer key={lectureId} lectureId={lectureId} fallbackDuration={lecture.duration_seconds} />
          </div>

          <div className="lecture-tabs">
            <WorkspaceTabs tabs={tabs} />
          </div>

          <div className={`workspace-tab-content ${isChatTab ? "workspace-tab-content--chat" : ""}`}>
            {/* Cross-fade between tabs, keyed on the pathname so it only
                fires on a real tab change. Chat skips the vertical rise so
                the composer doesn't jump mid-conversation. */}
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                className={isChatTab ? "tab-fill" : "tab-page"}
                initial={{ opacity: 0, y: isChatTab ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <Outlet context={{ lecture }} />
              </motion.div>
            </AnimatePresence>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this lecture?"
        confirmLabel="Delete lecture"
        busyLabel="Deleting..."
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      >
        <p>
          "{lecture.title}" and its transcript, chat history, notes and quizzes will be removed. This can't be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
