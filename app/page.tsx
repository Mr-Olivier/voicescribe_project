"use client";

import { useEffect, useState } from "react";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useTheme } from "@/components/ThemeProvider";

export default function Home() {
  const { isRecording, audioBlob, startRecording, stopRecording, reset } =
    useMediaRecorder();
  const { theme, toggle } = useTheme();

  const [transcript, setTranscript] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  // Live recording timer
  useEffect(() => {
    if (!isRecording) { setRecordingTime(0); return; }
    const id = setInterval(() => setRecordingTime((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  // Auto-transcribe when blob is ready
  useEffect(() => {
    if (audioBlob) transcribeAudio(audioBlob);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioBlob]);

  async function transcribeAudio(blob: Blob) {
    setIsTranscribing(true);
    setError("");
    try {
      const form = new FormData();
      form.append("audio", blob, "recording.webm");
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transcription failed.");
      setTranscript((prev) => (prev ? `${prev} ${data.text}` : data.text));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsTranscribing(false);
    }
  }

  async function handleMicClick() {
    setError("");
    if (isRecording) { stopRecording(); return; }
    reset();
    try {
      await startRecording();
    } catch {
      setError("Microphone access denied. Please allow microphone permissions and try again.");
    }
  }

  function handleCopy() {
    if (!transcript) return;
    navigator.clipboard.writeText(transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownload() {
    if (!transcript) return;
    const blob = new Blob([transcript], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transcript.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const fmt = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--text-primary)]">

      {/* ── Header ───────────────────────────────────────────── */}
      <header
        className="sticky top-0 z-10 border-b border-[var(--surface-border)]
                   bg-[var(--surface-glass)] backdrop-blur-md"
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center flex-shrink-0 shadow-sm">
              <MicIcon className="w-4 h-4 text-[#0b0f14]" />
            </div>
            <span className="font-semibold text-[15px] tracking-tight">VoiceScribe</span>
          </div>

          <button
            onClick={toggle}
            aria-label="Toggle light / dark mode"
            className="w-9 h-9 rounded-lg border border-[var(--surface-border)]
                       bg-[var(--surface-light)] hover:bg-[var(--surface-border)]
                       flex items-center justify-center transition-colors"
          >
            {theme === "dark"
              ? <SunIcon className="w-4 h-4 text-[var(--text-muted)]" />
              : <MoonIcon className="w-4 h-4 text-[var(--text-muted)]" />}
          </button>
        </div>
      </header>

      {/* ── Main ─────────────────────────────────────────────── */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">

        {/* Hero */}
        <div className="text-center pb-2">
          <h1 className="text-3xl sm:text-[2.5rem] font-bold tracking-tight leading-tight mb-3">
            Voice <span className="text-accent">→</span> Text
          </h1>
          <p className="text-[var(--text-muted)] text-sm sm:text-base max-w-sm mx-auto leading-relaxed">
            Tap the mic, speak naturally, and watch your words appear —
            powered by Groq&apos;s Whisper AI.
          </p>
        </div>

        {/* ── Recording card ───────────────────────────────────── */}
        <div
          className="bg-[var(--surface)] border border-[var(--surface-border)]
                     rounded-2xl p-8 sm:p-10 flex flex-col items-center gap-6"
          style={{ boxShadow: "var(--shadow-md)" }}
        >
          {/* Mic / Stop button */}
          <button
            onClick={handleMicClick}
            aria-label={isRecording ? "Stop recording" : "Start recording"}
            className={`
              relative flex items-center justify-center w-[88px] h-[88px] rounded-full
              transition-all duration-200 select-none
              focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30
              ${isRecording
                ? "bg-red-500 recording-pulse"
                : "bg-accent hover:brightness-110 active:scale-95"}
            `}
          >
            {isRecording
              ? <StopIcon className="w-8 h-8 text-white" />
              : <MicIcon className="w-10 h-10 text-[#0b0f14]" />}
          </button>

          {/* Status row */}
          <div className="h-7 flex items-center justify-center">
            {isRecording && (
              <div className="flex items-center gap-3 text-sm">
                {/* Waveform animation */}
                <div className="flex items-end gap-[3px] h-4">
                  {[0, 0.1, 0.2, 0.3, 0.15, 0.05].map((delay, i) => (
                    <span
                      key={i}
                      className="wave-bar w-[3px] h-full rounded-full bg-red-400 origin-bottom"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
                <span className="font-semibold text-red-400 tabular-nums">{fmt(recordingTime)}</span>
                <span className="text-[var(--text-muted)]">— tap to stop</span>
              </div>
            )}

            {!isRecording && isTranscribing && (
              <div className="flex items-center gap-2.5 text-sm text-accent">
                <Spinner />
                <span>Transcribing</span>
                <Equalizer />
              </div>
            )}

            {!isRecording && !isTranscribing && !error && (
              <span className="text-sm text-[var(--text-muted)]">
                Tap the microphone to start recording
              </span>
            )}

            {error && (
              <div className="flex items-center gap-2 text-sm text-red-400 max-w-xs text-center">
                <AlertIcon className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        {/* ── Transcript card ──────────────────────────────────── */}
        <div
          className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl overflow-hidden"
          style={{ boxShadow: "var(--shadow-md)" }}
        >
          {/* Toolbar */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--surface-border)]">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                Transcript
              </span>
              {wordCount > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface-light)] text-[var(--text-muted)]">
                  {wordCount} {wordCount === 1 ? "word" : "words"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5">
              <ToolbarBtn onClick={handleCopy} disabled={!transcript} title="Copy to clipboard">
                {copied
                  ? <CheckIcon className="w-3.5 h-3.5 text-accent" />
                  : <CopyIcon className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied!" : "Copy"}</span>
              </ToolbarBtn>

              <ToolbarBtn onClick={handleDownload} disabled={!transcript} title="Download as .txt">
                <DownloadIcon className="w-3.5 h-3.5" />
                <span>Download</span>
              </ToolbarBtn>

              <ToolbarBtn
                onClick={() => { setTranscript(""); setError(""); }}
                disabled={!transcript}
                title="Clear transcript"
                danger
              >
                <TrashIcon className="w-3.5 h-3.5" />
                <span>Clear</span>
              </ToolbarBtn>
            </div>
          </div>

          {/* Editable textarea */}
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            aria-label="Transcript"
            placeholder="Your transcribed text will appear here. You can also edit it directly."
            className="w-full min-h-[240px] resize-y bg-transparent px-4 py-4
                       text-sm leading-relaxed text-[var(--text-primary)]
                       placeholder:text-[var(--text-subtle)]
                       focus:outline-none"
          />

          {/* Stats footer — only when there's text */}
          {transcript && (
            <div className="px-4 py-2.5 border-t border-[var(--surface-border)] flex items-center justify-between">
              <span className="text-xs text-[var(--text-subtle)]">
                {transcript.length} characters
              </span>
              <span className="text-xs text-[var(--text-subtle)]">Editable</span>
            </div>
          )}
        </div>

        {/* Security note */}
        <p className="text-center text-xs text-[var(--text-subtle)] pb-2">
          Audio is processed securely server-side — your API key is never sent to the browser.
        </p>
      </main>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer className="border-t border-[var(--surface-border)] py-5">
        <p className="text-center text-xs text-[var(--text-muted)]">
          Built with{" "}
          <span className="text-[var(--text-primary)] font-medium">Next.js</span>,{" "}
          <span className="text-[var(--text-primary)] font-medium">TypeScript</span>,{" "}
          <span className="text-[var(--text-primary)] font-medium">Tailwind CSS</span>
          {" "}&amp;{" "}
          <span className="text-accent font-medium">Groq Whisper API</span>
        </p>
      </footer>
    </div>
  );
}

/* ── Toolbar button ──────────────────────────────────────────── */

function ToolbarBtn({
  children,
  onClick,
  disabled,
  title,
  danger = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  title: string;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`
        flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg
        transition-colors disabled:opacity-35 disabled:cursor-not-allowed
        ${danger
          ? "text-red-400 hover:bg-red-400/10 disabled:hover:bg-transparent"
          : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-light)]"}
      `}
    >
      {children}
    </button>
  );
}

/* ── Icons ───────────────────────────────────────────────────── */

function MicIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="23" />
      <line x1="8" x2="16" y1="23" y2="23" />
    </svg>
  );
}

function StopIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <rect x="5" y="5" width="14" height="14" rx="2.5" />
    </svg>
  );
}

function SunIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1"  x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22"   x2="5.64"  y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78"  x2="5.64"  y2="18.36" />
      <line x1="18.36" y1="5.64"  x2="19.78" y2="4.22" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function CopyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function AlertIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-20" cx="12" cy="12" r="10"
        stroke="currentColor" strokeWidth="3" />
      <path className="opacity-80" fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function Equalizer() {
  return (
    <div className="flex items-end gap-[3px] h-3.5">
      {[0, 0.12, 0.24, 0.36].map((delay, i) => (
        <span
          key={i}
          className="eq-bar w-[3px] h-full rounded-full bg-accent origin-bottom"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
    </div>
  );
}
