import { useEffect, useState } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { api, ApiError } from "../api";
import ErrorBanner from "../components/ErrorBanner";
import { textClass } from "../utils/urdu";

export default function TranscriptPage() {
  const { lecture } = useOutletContext();
  const { lectureId } = useParams();
  const [text, setText] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setText(null);
    setError("");
    api
      .getTranscript(lectureId)
      .then((res) => setText(res.text))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load transcript."));
  }, [lectureId]);

  const handleCopy = async () => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${lecture.title.replace(/[^\w\-]+/g, "_") || lectureId}-transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) return <ErrorBanner message={error} />;

  if (!text) {
    return (
      <p className="muted">
        <span className="spinner" /> Loading transcript...
      </p>
    );
  }

  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());

  return (
    <div>
      <div className="transcript-toolbar">
        <span className="muted">{paragraphs.length} paragraph{paragraphs.length === 1 ? "" : "s"}</span>
        <div className="transcript-toolbar-actions">
          <button className="btn btn-secondary btn-sm" onClick={handleCopy}>
            {copied ? "Copied!" : "Copy text"}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleDownload}>
            Download .txt
          </button>
        </div>
      </div>

      <motion.div
        className="transcript-content card"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      >
        {paragraphs.map((p, i) => (
          <p key={i} dir="auto" className={`transcript-paragraph ${textClass(p)}`.trim()}>
            {p.trim()}
          </p>
        ))}
      </motion.div>
    </div>
  );
}