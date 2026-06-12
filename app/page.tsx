"use client";

import { useEffect, useState } from "react";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";

export default function Home() {
  const { isRecording, audioBlob, startRecording, stopRecording, reset } =
    useMediaRecorder();

  const [transcript, setTranscript] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Whenever a finished recording becomes available, send it to the API.
  useEffect(() => {
    if (audioBlob) {
      transcribeAudio(audioBlob);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioBlob]);

  async function transcribeAudio(blob: Blob) {
    setIsTranscribing(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("audio", blob, "recording.webm");

      const res = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Transcription failed.");
      }

      setTranscript((prev) => (prev ? `${prev} ${data.text}` : data.text));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsTranscribing(false);
    }
  }

  async function handleRecordClick() {
    setError("");

    if (isRecording) {
      stopRecording();
      return;
    }

    reset();
    try {
      await startRecording();
    } catch {
      setError(
        "Microphone access was denied. Please allow microphone permissions and try again."
      );
    }
  }

  function handleCopy() {
    if (!transcript) return;
    navigator.clipboard.writeText(transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function handleDownload() {
    if (!transcript) return;
    const blob = new Blob([transcript], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "transcript.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleClear() {
    setTranscript("");
    setError("");
  }

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12 sm:py-20">
      <div className="w-full max-w-2xl flex flex-col items-center">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Voice <span className="text-accent">→</span> Text
          </h1>
          <p className="text-[var(--text-muted)] mt-2 text-sm sm:text-base">
            Tap the mic, speak naturally, and watch your words appear —
            powered by Groq&apos;s Whisper API.
          </p>
        </div>

        {/* Record Button */}
        <button
          onClick={handleRecordClick}
          className={`relative flex items-center justify-center w-24 h-24 rounded-full transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-accent/50
            ${
              isRecording
                ? "bg-red-500 recording-pulse"
                : "bg-accent hover:bg-accent-dark"
            }`}
          aria-label={isRecording ? "Stop recording" : "Start recording"}
        >
          {isRecording ? (
            <span className="w-6 h-6 rounded-sm bg-white" />
          ) : (
            <MicIcon className="w-9 h-9 text-[#0b0f14]" />
          )}
        </button>

        {/* Status */}
        <div className="mt-5 h-6 flex items-center gap-2 text-sm text-[var(--text-muted)]">
          {isRecording && <span>Listening… tap again to stop</span>}
          {!isRecording && isTranscribing && (
            <div className="flex items-center gap-1.5">
              <span>Transcribing</span>
              <Equalizer />
            </div>
          )}
          {!isRecording && !isTranscribing && !error && (
            <span>Tap the mic to start recording</span>
          )}
          {error && <span className="text-red-400">{error}</span>}
        </div>

        {/* Transcript Box */}
        <div className="w-full mt-10">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-[var(--text-muted)]">
              Transcript
            </span>
            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                disabled={!transcript}
                className="text-xs px-3 py-1.5 rounded-md bg-[var(--surface-light)] hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {copied ? "Copied!" : "Copy"}
              </button>
              <button
                onClick={handleDownload}
                disabled={!transcript}
                className="text-xs px-3 py-1.5 rounded-md bg-[var(--surface-light)] hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Download .txt
              </button>
              <button
                onClick={handleClear}
                disabled={!transcript}
                className="text-xs px-3 py-1.5 rounded-md bg-[var(--surface-light)] hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Your transcribed text will appear here. You can also edit it directly."
            className="w-full min-h-[220px] resize-y rounded-xl bg-[var(--surface)] border border-white/5 p-4 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-accent/40"
          />
        </div>

        <footer className="mt-10 text-xs text-[var(--text-muted)] text-center">
          Built with Next.js, TypeScript, Tailwind CSS &amp; Groq Whisper API.
        </footer>
      </div>
    </main>
  );
}

function MicIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="23" />
      <line x1="8" x2="16" y1="23" y2="23" />
    </svg>
  );
}

function Equalizer() {
  const bars = [0, 1, 2, 3];
  return (
    <div className="flex items-end gap-0.5 h-3">
      {bars.map((i) => (
        <span
          key={i}
          className="eq-bar w-0.5 h-full bg-accent rounded-full origin-bottom"
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </div>
  );
}
