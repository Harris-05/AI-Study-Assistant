import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CaretRight, FileAudio, MagnifyingGlass, UploadSimple, Waveform, X } from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import { useLectures } from "../context/LecturesContext.jsx";
import StatusBadge from "../components/StatusBadge";
import ErrorBanner from "../components/ErrorBanner";
import MetaList from "../components/MetaList.jsx";
import { formatDate, formatDuration } from "../utils/lectureFormat.js";
import { saveLocalAudio } from "../utils/localAudio.js";

const OUTPUT_LANGUAGES = ["mixed", "urdu", "english", "arabic"];
const ACCEPTED_EXTENSIONS = [
  ".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wma", ".mp4", ".mov", ".mkv", ".webm",
];

const EMPTY_FORM = {
  title: "",
  course: "",
  instructor: "",
  semester: "",
  lecture_date: "",
  output_language: "mixed",
  language_code_hint: "",
  file: null,
};

const fadeUp = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } },
};

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function hasAcceptedExtension(name) {
  const lower = name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/* The /app index route: the lecture library and the upload form. The
   sidebar's "New lecture" button routes here with `state.openUpload` so
   the form opens straight away from anywhere in the workspace. */
export default function LectureListPage() {
  const location = useLocation();
  const { lectures, error: listError, refresh } = useLectures();
  const [showForm, setShowForm] = useState(Boolean(location.state?.openUpload));
  const [query, setQuery] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (location.state?.openUpload) setShowForm(true);
  }, [location.state]);

  const setField = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const chooseFile = (file) => {
    if (!file) return;
    if (!hasAcceptedExtension(file.name)) {
      setUploadError("That file type isn't supported. Use an audio or video file such as mp3, wav, m4a or mp4.");
      return;
    }
    setUploadError("");
    setForm((f) => ({ ...f, file }));
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!form.file) {
      setUploadError("Please choose an audio/video file.");
      return;
    }
    setUploading(true);
    setUploadError("");

    const fd = new FormData();
    fd.append("file", form.file);
    fd.append("title", form.title || form.file.name);
    if (form.course) fd.append("course", form.course);
    if (form.instructor) fd.append("instructor", form.instructor);
    if (form.semester) fd.append("semester", form.semester);
    if (form.lecture_date) fd.append("lecture_date", form.lecture_date);
    fd.append("output_language", form.output_language);
    if (form.language_code_hint) fd.append("language_code_hint", form.language_code_hint);

    try {
      const created = await api.uploadLecture(fd);
      // Keep a copy in this browser so the recording still plays after the server clears its disk.
      if (created?.lecture_id) await saveLocalAudio(created.lecture_id, form.file);
      setForm(EMPTY_FORM);
      setShowForm(false);
      await refresh();
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const visible = useMemo(() => {
    if (!lectures) return null;
    const q = query.trim().toLowerCase();
    const sorted = [...lectures].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (!q) return sorted;
    return sorted.filter((l) =>
      [l.title, l.course, l.instructor, l.semester].filter(Boolean).join(" ").toLowerCase().includes(q)
    );
  }, [lectures, query]);

  const total = lectures?.length ?? 0;

  return (
    <motion.div className="workspace-page" initial="hidden" animate="show" variants={fadeUp}>
      <div className="page-col">
        <header className="page-head">
          <div>
            <h1 className="page-title">Lectures</h1>
            <p className="page-subtitle">
              {lectures === null
                ? "Loading your library"
                : total === 0
                  ? "Upload a recording to get a transcript, notes, quizzes and a chat."
                  : `${total} ${total === 1 ? "lecture" : "lectures"}`}
            </p>
          </div>
          <button
            type="button"
            className="ws-btn ws-btn-primary"
            aria-expanded={showForm}
            onClick={() => setShowForm((v) => !v)}
          >
            <UploadSimple />
            Upload lecture
          </button>
        </header>

        <AnimatePresence initial={false}>
          {showForm && (
            <motion.form
              className="upload-panel"
              onSubmit={handleUpload}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="upload-panel-inner">
                <div className="upload-panel-head">
                  <h2>New lecture</h2>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Close upload form"
                    onClick={() => setShowForm(false)}
                    disabled={uploading}
                  >
                    <X />
                  </button>
                </div>

                <ErrorBanner message={uploadError} />

                <label
                  className={`dropzone ${dragging ? "is-dragging" : ""} ${form.file ? "has-file" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    chooseFile(e.dataTransfer.files?.[0]);
                  }}
                >
                  <input
                    type="file"
                    className="dropzone-input"
                    accept={ACCEPTED_EXTENSIONS.join(",")}
                    onChange={(e) => chooseFile(e.target.files?.[0])}
                    disabled={uploading}
                  />
                  {form.file ? (
                    <>
                      <FileAudio size={26} />
                      <span className="dropzone-title">{form.file.name}</span>
                      <span className="dropzone-hint">{formatBytes(form.file.size)}. Click to choose a different file.</span>
                    </>
                  ) : (
                    <>
                      <UploadSimple size={26} />
                      <span className="dropzone-title">Drop an audio or video file here</span>
                      <span className="dropzone-hint">or click to browse. mp3, wav, m4a, mp4 and more.</span>
                    </>
                  )}
                </label>

                <div className="form-grid">
                  <div className="field form-wide">
                    <label htmlFor="lec-title">Title</label>
                    <input
                      id="lec-title"
                      value={form.title}
                      onChange={setField("title")}
                      placeholder="OOP Lecture 5, Inheritance"
                      disabled={uploading}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="lec-course">Course</label>
                    <input id="lec-course" value={form.course} onChange={setField("course")} disabled={uploading} />
                  </div>
                  <div className="field">
                    <label htmlFor="lec-instructor">Instructor</label>
                    <input
                      id="lec-instructor"
                      value={form.instructor}
                      onChange={setField("instructor")}
                      disabled={uploading}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="lec-semester">Semester</label>
                    <input id="lec-semester" value={form.semester} onChange={setField("semester")} disabled={uploading} />
                  </div>
                  <div className="field">
                    <label htmlFor="lec-date">Lecture date</label>
                    <input
                      id="lec-date"
                      type="date"
                      value={form.lecture_date}
                      onChange={setField("lecture_date")}
                      disabled={uploading}
                    />
                  </div>
                </div>

                <div className="field">
                  <span className="field-label" id="lang-label">
                    Transcript language
                  </span>
                  <div className="seg" role="radiogroup" aria-labelledby="lang-label">
                    {OUTPUT_LANGUAGES.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        role="radio"
                        aria-checked={form.output_language === lang}
                        className={`seg-option ${form.output_language === lang ? "active" : ""}`}
                        onClick={() => setForm((f) => ({ ...f, output_language: lang }))}
                        disabled={uploading}
                      >
                        {lang[0].toUpperCase() + lang.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <details className="advanced">
                  <summary>Advanced</summary>
                  <div className="field">
                    <label htmlFor="lec-hint">Speech language hint (ISO 639-3, optional)</label>
                    <input
                      id="lec-hint"
                      value={form.language_code_hint}
                      onChange={setField("language_code_hint")}
                      placeholder="urd, eng"
                      disabled={uploading}
                    />
                  </div>
                </details>

                <div className="upload-panel-foot">
                  <p className="upload-note">
                    Transcription, cleaning and indexing finish before this page updates. Keep this tab open.
                  </p>
                  <button className="ws-btn ws-btn-primary" type="submit" disabled={uploading}>
                    {uploading && <span className="mini-spinner mini-spinner-light" />}
                    {uploading ? "Processing lecture..." : "Upload and process"}
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        <ErrorBanner message={listError} />

        {total > 0 && (
          <label className="list-search">
            <MagnifyingGlass />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, course or instructor"
              aria-label="Search lectures"
            />
          </label>
        )}

        {visible === null && !listError && (
          <div className="lecture-rows" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="lecture-row lecture-row-skeleton">
                <span className="skeleton skeleton-tile" />
                <span className="lecture-row-main">
                  <span className="skeleton" style={{ width: `${60 - i * 8}%`, height: 14 }} />
                  <span className="skeleton" style={{ width: "30%", height: 11 }} />
                </span>
              </div>
            ))}
          </div>
        )}

        {lectures && total === 0 && !showForm && (
          <div className="empty-panel">
            <span className="empty-panel-icon">
              <Waveform size={26} />
            </span>
            <h2>No lectures yet</h2>
            <p>Upload a lecture recording and it becomes a searchable transcript you can chat with, study from and quiz yourself on.</p>
            <button type="button" className="ws-btn ws-btn-primary" onClick={() => setShowForm(true)}>
              <UploadSimple />
              Upload your first lecture
            </button>
          </div>
        )}

        {visible && total > 0 && visible.length === 0 && (
          <p className="list-empty">No lectures match "{query}".</p>
        )}

        {visible && visible.length > 0 && (
          <motion.ul className="lecture-rows" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.03 } } }}>
            {visible.map((l) => (
              <motion.li key={l.lecture_id} variants={fadeUp}>
                <Link to={`/app/lectures/${l.lecture_id}`} className="lecture-row">
                  <span className="lecture-row-icon">
                    <Waveform />
                  </span>
                  <span className="lecture-row-main">
                    <span className="lecture-row-title">{l.title}</span>
                    <MetaList
                      items={[l.course, l.instructor, formatDuration(l.duration_seconds)]}
                      className="lecture-row-meta"
                    />
                    {!l.course && !l.instructor && !l.duration_seconds && (
                      <span className="lecture-row-meta">{l.original_filename}</span>
                    )}
                  </span>
                  <span className="lecture-row-side">
                    {l.status === "completed" ? (
                      <span className="lecture-row-date">{formatDate(l.created_at)}</span>
                    ) : (
                      <StatusBadge status={l.status} />
                    )}
                    <CaretRight size={16} />
                  </span>
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </div>
    </motion.div>
  );
}
