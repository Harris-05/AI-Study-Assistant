import { useEffect, useState } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowsClockwise, DownloadSimple, Notepad } from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import ErrorBanner from "../components/ErrorBanner";
import { textClass } from "../utils/urdu";

const staggerList = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const fadeUp = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] } },
};

export default function NotesPage() {
  useOutletContext();
  const { lectureId } = useParams();
  const [notesList, setNotesList] = useState(null);
  const [activeNotes, setActiveNotes] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setNotesList(null);
    setActiveNotes(null);
    api
      .listNotes(lectureId)
      .then((list) => {
        setNotesList(list);
        if (list.length > 0) setActiveNotes(list[0]);
      })
      .catch(() => setNotesList([]));
  }, [lectureId]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError("");
    try {
      const notes = await api.generateNotes(lectureId);
      setNotesList((prev) => [notes, ...(prev || [])]);
      setActiveNotes(notes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Notes generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  if (notesList === null) {
    return (
      <div className="reading-col" aria-busy="true">
        {[100, 88, 94, 70].map((w, i) => (
          <span key={i} className="skeleton skeleton-line" style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  }

  const data = activeNotes?.data;

  return (
    <div className="reading-col reading-col-wide">
      <div className="notes-toolbar">
        <div className="notes-toolbar-left">
          {notesList.length > 0 && (
            <select
              className="quiz-select"
              value={activeNotes?.id || ""}
              onChange={(e) => setActiveNotes(notesList.find((n) => n.id === Number(e.target.value)))}
            >
              {notesList.map((n) => (
                <option key={n.id} value={n.id}>
                  {new Date(n.created_at).toLocaleString()} · {n.num_sections} sections
                </option>
              ))}
            </select>
          )}
        </div>
        <button type="button" className="ws-btn ws-btn-quiet ws-btn-sm" onClick={handleGenerate} disabled={generating}>
          {generating ? <span className="mini-spinner" /> : <ArrowsClockwise />}
          {generating ? "Generating..." : notesList.length > 0 ? "Regenerate notes" : "Generate notes"}
        </button>
      </div>

      <ErrorBanner message={error} />

      {!activeNotes && !generating && (
        <div className="empty-panel">
          <span className="empty-panel-icon">
            <Notepad size={26} />
          </span>
          <h2>No notes yet</h2>
          <p>
            Notes read the whole transcript and keep the definitions, key facts and conclusions, without the filler.
          </p>
          <button type="button" className="ws-btn ws-btn-primary" onClick={handleGenerate}>
            Generate notes
          </button>
        </div>
      )}

      {generating && !activeNotes && (
        <div className="empty-panel" role="status">
          <span className="mini-spinner mini-spinner-lg" aria-hidden="true" />
          <h2>Reading the transcript</h2>
          <p>Long lectures are summarized in batches, so this can take a little while.</p>
        </div>
      )}

      {activeNotes && data && (
        <motion.div key={activeNotes.id} initial="hidden" animate="show" variants={staggerList}>
          <div className="export-row">
            <a className="ws-btn ws-btn-quiet ws-btn-sm" href={api.notesExportUrl(lectureId, activeNotes.id, "md")}>
              <DownloadSimple /> .md
            </a>
            <a className="ws-btn ws-btn-quiet ws-btn-sm" href={api.notesExportUrl(lectureId, activeNotes.id, "json")}>
              <DownloadSimple /> .json
            </a>
          </div>

          {data.summary && (
            <motion.div className="notes-summary-card" variants={fadeUp}>
              <h2 className="notes-summary-label">Summary</h2>
              <p dir="auto" className={textClass(data.summary)}>
                {data.summary}
              </p>
            </motion.div>
          )}

          {(data.sections || []).map((section, i) => (
            <motion.section key={i} className="notes-section" variants={fadeUp}>
              <h3 className={`notes-section-heading ${textClass(section.heading)}`.trim()} dir="auto">
                {section.heading}
              </h3>
              <ul className="notes-points">
                {(section.points || []).map((point, j) => (
                  <li key={j} dir="auto" className={textClass(point)}>
                    {point}
                  </li>
                ))}
              </ul>
            </motion.section>
          ))}

          {data.key_terms?.length > 0 && (
            <motion.section className="notes-section" variants={fadeUp}>
              <h3 className="notes-section-heading">Key terms</h3>
              <div className="notes-glossary">
                {data.key_terms.map((kt, i) => (
                  <div key={i} className="notes-term-card">
                    <div className={`notes-term-name ${textClass(kt.term)}`.trim()} dir="auto">
                      {kt.term}
                    </div>
                    <div className={`notes-term-def ${textClass(kt.definition)}`.trim()} dir="auto">
                      {kt.definition}
                    </div>
                  </div>
                ))}
              </div>
            </motion.section>
          )}
        </motion.div>
      )}
    </div>
  );
}
