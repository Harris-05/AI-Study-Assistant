import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { CaretDown, CaretUp, Check, Copy, DownloadSimple, MagnifyingGlass, Minus, Plus, X } from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import ErrorBanner from "../components/ErrorBanner";
import { Lines } from "../components/LangText";
import ScriptText from "../components/ScriptText";
import { toBlocks } from "../utils/inlineText";
import { describeParagraph } from "../utils/urdu";
import { countMatches, splitByQuery, wordCount } from "../utils/transcriptTools.js";

const SIZES = ["s", "m", "l"];
const SIZE_KEY = "transcript-text-size";

function loadSize() {
  try {
    const saved = localStorage.getItem(SIZE_KEY);
    return SIZES.includes(saved) ? saved : "m";
  } catch {
    return "m";
  }
}

/* The main page of a lecture: the cleaned transcript, set for reading, with
   find-in-text and a text size control. The recording plays above it. */
export default function TranscriptPage() {
  const { lecture } = useOutletContext();
  const { lectureId } = useParams();
  const [text, setText] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(0);
  const [size, setSize] = useState(loadSize);
  const articleRef = useRef(null);

  useEffect(() => {
    setText(null);
    setError("");
    setQuery("");
    api
      .getTranscript(lectureId)
      .then((res) => setText(res.text))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load transcript."));
  }, [lectureId]);

  const paragraphs = useMemo(() => (text ? text.split(/\n{2,}/).filter((p) => p.trim()) : []), [text]);
  // Each paragraph is laid out once. Mixed English and Arabic is cut into
  // blocks (one language per line); search runs over the same pieces so the
  // match count always agrees with what is highlighted.
  const docs = useMemo(
    () =>
      paragraphs.map((raw) => {
        const text = raw.trim();
        const layout = describeParagraph(text, lecture.output_language);
        const blocks = layout.runs && layout.dir === "ltr" ? toBlocks([{ text, kind: "plain" }]) : null;
        return { text, layout, blocks };
      }),
    [paragraphs, lecture.output_language],
  );
  const total = useMemo(
    () =>
      docs.reduce(
        (sum, d) => sum + countMatches(d.blocks ? d.blocks.flatMap((b) => b.runs.map((r) => r.text)) : [d.text], query),
        0,
      ),
    [docs, query],
  );
  const words = useMemo(() => wordCount(text), [text]);

  useEffect(() => {
    setCurrent(0);
  }, [query]);

  useEffect(() => {
    if (!total) return;
    articleRef.current?.querySelector(`[data-hit="${current}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [current, total, query]);

  const changeSize = (step) => {
    const next = SIZES[Math.min(Math.max(SIZES.indexOf(size) + step, 0), SIZES.length - 1)];
    setSize(next);
    try {
      localStorage.setItem(SIZE_KEY, next);
    } catch {
      /* private mode: the size just won't be remembered */
    }
  };

  const step = (delta) => setCurrent((c) => (total ? (c + delta + total) % total : 0));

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

  if (error) {
    return (
      <div className="reading-col">
        <ErrorBanner message={error} />
      </div>
    );
  }

  if (!text) {
    return (
      <div className="reading-col" aria-busy="true">
        {[92, 100, 84, 96, 60].map((w, i) => (
          <span key={i} className="skeleton skeleton-line" style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  }

  let hit = 0; // running number of the match being rendered

  return (
    <div className="reading-col">
      <div className="reading-toolbar">
        <div className="find-box">
          <MagnifyingGlass size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                step(e.shiftKey ? -1 : 1);
              } else if (e.key === "Escape") {
                setQuery("");
              }
            }}
            placeholder="Find in transcript"
            aria-label="Find in transcript"
            dir="auto"
          />
          {query.trim() && (
            <>
              <span className="find-count" aria-live="polite">
                {total ? `${current + 1} of ${total}` : "No matches"}
              </span>
              <button type="button" className="icon-btn find-btn" onClick={() => step(-1)} disabled={!total} aria-label="Previous match">
                <CaretUp size={15} />
              </button>
              <button type="button" className="icon-btn find-btn" onClick={() => step(1)} disabled={!total} aria-label="Next match">
                <CaretDown size={15} />
              </button>
              <button type="button" className="icon-btn find-btn" onClick={() => setQuery("")} aria-label="Clear search">
                <X size={15} />
              </button>
            </>
          )}
        </div>

        <div className="reading-actions">
          <div className="size-control" role="group" aria-label="Text size">
            <button
              type="button"
              className="icon-btn find-btn"
              onClick={() => changeSize(-1)}
              disabled={size === SIZES[0]}
              aria-label="Smaller text"
              title="Smaller text"
            >
              <Minus size={15} />
            </button>
            <span className="size-label" aria-hidden="true">
              Aa
            </span>
            <button
              type="button"
              className="icon-btn find-btn"
              onClick={() => changeSize(1)}
              disabled={size === SIZES[SIZES.length - 1]}
              aria-label="Larger text"
              title="Larger text"
            >
              <Plus size={15} />
            </button>
          </div>
          <button type="button" className="ws-btn ws-btn-quiet ws-btn-sm" onClick={handleCopy}>
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className="ws-btn ws-btn-quiet ws-btn-sm" onClick={handleDownload}>
            <DownloadSimple />
            .txt
          </button>
        </div>
      </div>

      <p className="reading-count">
        {words.toLocaleString()} words, {paragraphs.length} paragraph{paragraphs.length === 1 ? "" : "s"}
      </p>

      <article ref={articleRef} className="transcript-content" data-size={size}>
        {docs.map(({ text: paragraph, layout, blocks }, i) => {
          // Wraps matches of the search in <mark>, numbering them in reading order.
          const highlight = (value, wrap = (x) => x) =>
            splitByQuery(value, query).map((piece, j) => {
              if (!piece.match) return <span key={j}>{wrap(piece.text)}</span>;
              const n = hit++;
              return (
                <mark key={j} data-hit={n} className={n === current ? "is-current" : ""}>
                  {wrap(piece.text)}
                </mark>
              );
            });

          return (
            <p key={i} dir={layout.dir} className={`transcript-paragraph ${layout.cls}`.trim()}>
              {blocks ? (
                <Lines blocks={blocks.map((b) => ({ ...b, runs: b.runs.map((r) => ({ ...r, node: highlight(r.text) })) }))} />
              ) : (
                highlight(paragraph, (value) => (layout.runs ? <ScriptText text={value} base={layout.dir} /> : value))
              )}
            </p>
          );
        })}
      </article>
    </div>
  );
}
