import { useEffect, useRef, useState } from "react";
import { useOutletContext, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUp, CaretDown, Check, Copy } from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import ErrorBanner from "../components/ErrorBanner";
import Markdown from "../components/Markdown.jsx";
import { textClass } from "../utils/urdu";

const SUGGESTIONS = [
  "Summarize the main points of this lecture",
  "List the key terms and what they mean",
  "What should I review first before an exam?",
];

export default function ChatPage() {
  useOutletContext(); // lecture available if needed later
  const { lectureId } = useParams();
  const [messages, setMessages] = useState(null);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  // Id of the message currently doing its word-reveal animation -- only
  // set right after a fresh answer comes back, never for history loaded
  // from the API, so re-opening a chat doesn't replay every answer.
  const [streamingId, setStreamingId] = useState(null);
  const logEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    setMessages(null);
    setStreamingId(null);
    api
      .getChatHistory(lectureId)
      .then(setMessages)
      .catch(() => setMessages([]));
  }, [lectureId]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, asking]);

  // Auto-grow the composer with content instead of a fixed-height box.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [question]);

  const ask = async (text) => {
    const q = text.trim();
    if (!q || asking) return;

    setAsking(true);
    setError("");
    setQuestion("");
    try {
      const msg = await api.askQuestion(lectureId, q);
      setMessages((prev) => [...(prev || []), msg]);
      setStreamingId(msg.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not get an answer.");
      setQuestion(q); // give the question back so it isn't lost
    } finally {
      setAsking(false);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ask(question);
  };

  return (
    <div className="chat-shell">
      <div className="chat-scroll">
        <div className="chat-thread">
          {messages === null && (
            <div className="chat-loading" aria-busy="true">
              <span className="skeleton" style={{ width: "46%", height: 14 }} />
              <span className="skeleton" style={{ width: "72%", height: 14 }} />
              <span className="skeleton" style={{ width: "60%", height: 14 }} />
            </div>
          )}

          {messages?.length === 0 && (
            <div className="chat-empty">
              <h2 className="chat-empty-title">Ask about this lecture</h2>
              <p className="chat-empty-text">
                Answers come only from what was said in the recording. If the lecture doesn't cover something, you'll be
                told so.
              </p>
              <div className="chat-suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="chat-suggestion" onClick={() => ask(s)} disabled={asking}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages?.map((m) => (
            <ChatExchange
              key={m.id}
              message={m}
              streaming={m.id === streamingId}
              onStreamDone={() => setStreamingId(null)}
            />
          ))}

          {asking && (
            <div className="msg msg-assistant" role="status">
              <div className="msg-body chat-thinking">
                Reading the lecture
                <span className="loading-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            </div>
          )}

          <div ref={logEndRef} />
        </div>
      </div>

      <div className="chat-dock">
        {error && <ErrorBanner message={error} />}

        <form className="chat-composer" onSubmit={handleSubmit}>
          <textarea
            ref={textareaRef}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about this lecture"
            aria-label="Your question"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(question);
              }
            }}
          />
          <button className="chat-send-btn" type="submit" disabled={asking || !question.trim()} aria-label="Send">
            {asking ? <span className="mini-spinner mini-spinner-light" /> : <ArrowUp weight="bold" />}
          </button>
        </form>
        <p className="chat-footnote">Answers are based only on this lecture's transcript.</p>
      </div>
    </div>
  );
}

function ChatExchange({ message, streaming, onStreamDone }) {
  const [showSources, setShowSources] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revealCount, setRevealCount] = useState(streaming ? 0 : null);
  const hasSources = message.sources?.length > 0;

  // Word-by-word reveal to simulate streaming, since the API returns the
  // full answer in one response rather than tokens over time.
  const tokens = message.answer.split(/(\s+)/);
  useEffect(() => {
    if (!streaming) return;
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setRevealCount(i);
      if (i >= tokens.length) {
        clearInterval(id);
        onStreamDone?.();
      }
    }, 16);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming, message.id]);

  const displayedAnswer = streaming && revealCount !== null ? tokens.slice(0, revealCount).join("") : message.answer;
  const stillRevealing = streaming && revealCount !== null && revealCount < tokens.length;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <>
      <motion.div
        className="msg msg-user"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <div className={`msg-bubble ${textClass(message.question)}`.trim()} dir="auto">
          {message.question}
        </div>
      </motion.div>

      <motion.div
        className="msg msg-assistant"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.04 }}
      >
        <div className="msg-body">
          <div className="chat-answer-text">
            <Markdown text={displayedAnswer} />
            {stillRevealing && <span className="typing-caret" />}
          </div>

          {!stillRevealing && (
            <div className="msg-actions">
              <button type="button" className="msg-action" onClick={handleCopy} aria-label="Copy answer">
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Copied" : "Copy"}
              </button>
              {hasSources && (
                <button
                  type="button"
                  className="msg-action"
                  aria-expanded={showSources}
                  onClick={() => setShowSources((v) => !v)}
                >
                  {message.sources.length} source{message.sources.length === 1 ? "" : "s"}
                  <CaretDown size={13} className={showSources ? "caret-open" : ""} />
                </button>
              )}
            </div>
          )}

          {hasSources && !stillRevealing && showSources && (
            <div className="chat-sources">
              {message.sources.map((s, i) => (
                <div key={i} className="chat-source">
                  <div className="chat-source-meta">
                    Passage {s.chunk_index}, {(s.confidence * 100).toFixed(0)}% match
                  </div>
                  <div className={`chat-source-text ${textClass(s.text)}`.trim()} dir="auto">
                    {s.text.slice(0, 220)}...
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
}
