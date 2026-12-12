import { useEffect, useRef, useState } from "react";
import { ClockClockwise, ClockCounterClockwise, FolderOpen, Pause, Play, SpeakerSlash } from "@phosphor-icons/react";
import { api } from "../api";
import { formatClock, nextRate } from "../utils/transcriptTools.js";
import { isMediaFile, loadLocalAudio, saveLocalAudio } from "../utils/localAudio.js";

const SKIP_SECONDS = 15;

/* The lecture recording, kept above the tabs so it keeps playing while the
   reader moves between transcript, notes and quiz. The recording is fetched
   through a short-lived signed link (see api.getAudioUrl). */
export default function AudioPlayer({ lectureId, fallbackDuration }) {
  const audioRef = useRef(null);
  const resumeAt = useRef(null);
  const retried = useRef(false);
  const fromDevice = useRef(false);
  const [src, setSrc] = useState(null);
  const [pickError, setPickError] = useState("");
  const [state, setState] = useState("loading"); // loading | ready | unavailable | error
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(fallbackDuration || 0);
  const [rate, setRate] = useState(1);

  // A copy kept in this browser wins: it survives the server clearing its disk.
  // Otherwise ask the server for its copy.
  useEffect(() => {
    let cancelled = false;
    let objectUrl = null;
    retried.current = false;
    fromDevice.current = false;
    setPickError("");
    setState("loading");
    (async () => {
      const saved = await loadLocalAudio(lectureId);
      if (cancelled) return;
      if (saved) {
        objectUrl = URL.createObjectURL(saved);
        fromDevice.current = true;
        setSrc(objectUrl);
        setState("ready");
        return;
      }
      try {
        const url = await api.getAudioUrl(lectureId);
        if (cancelled) return;
        setSrc(url);
        setState("ready");
      } catch (err) {
        if (!cancelled) setState(err.code === "audio_unavailable" ? "unavailable" : "error");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [lectureId]);

  const chooseFile = async (file) => {
    if (!file) return;
    if (!isMediaFile(file)) {
      setPickError("That isn't an audio or video file.");
      return;
    }
    setPickError("");
    const kept = await saveLocalAudio(lectureId, file);
    fromDevice.current = true;
    retried.current = false;
    setSrc(URL.createObjectURL(file));
    setState("ready");
    if (!kept) setPickError("Playing now, but this browser wouldn't keep a copy for next time.");
  };

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, src]);

  const handleLoaded = () => {
    const audio = audioRef.current;
    if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    audio.playbackRate = rate;
    if (resumeAt.current !== null) {
      audio.currentTime = resumeAt.current;
      resumeAt.current = null;
    }
  };

  // The signed link can expire while the page stays open. Ask for a fresh
  // one once and carry on from the same spot.
  const handleError = async () => {
    if (fromDevice.current) {
      setState("error");
      return;
    }
    if (retried.current) {
      setState("error");
      return;
    }
    retried.current = true;
    resumeAt.current = audioRef.current?.currentTime || 0;
    try {
      setSrc(await api.getAudioUrl(lectureId));
    } catch {
      setState("error");
    }
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  const seek = (seconds) => {
    const audio = audioRef.current;
    if (!audio) return;
    const limit = duration || audio.duration || seconds;
    audio.currentTime = Math.min(Math.max(seconds, 0), limit);
    setTime(audio.currentTime);
  };

  if (state === "loading") {
    return <div className="audio-bar audio-bar-loading" aria-busy="true" />;
  }

  if (state !== "ready") {
    return (
      <div className="audio-bar audio-bar-muted" role="status">
        <SpeakerSlash size={18} />
        <span className="audio-note">
          {state === "unavailable"
            ? "The server no longer has this recording."
            : "The recording couldn't be loaded."}{" "}
          {pickError || "Play it from a file on this device."}
        </span>
        <label className="ws-btn ws-btn-quiet ws-btn-sm audio-pick">
          <FolderOpen />
          Choose file
          <input
            type="file"
            accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.wma,.mp4,.mov,.mkv,.webm"
            onChange={(e) => {
              chooseFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    );
  }

  const percent = duration ? Math.min((time / duration) * 100, 100) : 0;

  return (
    <div className="audio-bar" role="group" aria-label="Lecture recording">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={handleLoaded}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={handleError}
      />

      <button type="button" className="audio-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
        {playing ? <Pause weight="fill" size={20} /> : <Play weight="fill" size={20} />}
      </button>

      <button
        type="button"
        className="icon-btn audio-skip"
        onClick={() => seek(time - SKIP_SECONDS)}
        aria-label={`Back ${SKIP_SECONDS} seconds`}
        title={`Back ${SKIP_SECONDS} seconds`}
      >
        <ClockCounterClockwise />
      </button>
      <button
        type="button"
        className="icon-btn audio-skip"
        onClick={() => seek(time + SKIP_SECONDS)}
        aria-label={`Forward ${SKIP_SECONDS} seconds`}
        title={`Forward ${SKIP_SECONDS} seconds`}
      >
        <ClockClockwise />
      </button>

      <span className="audio-time">{formatClock(time)}</span>
      <input
        type="range"
        className="audio-scrub"
        min={0}
        max={duration || 0}
        step={1}
        value={Math.min(time, duration || 0)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Seek"
        aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
        style={{ "--pct": `${percent}%` }}
      />
      <span className="audio-time">{formatClock(duration)}</span>

      <button
        type="button"
        className="audio-rate"
        onClick={() => setRate((r) => nextRate(r))}
        aria-label={`Playback speed ${rate} times. Change speed`}
        title="Playback speed"
      >
        {rate}×
      </button>
    </div>
  );
}
