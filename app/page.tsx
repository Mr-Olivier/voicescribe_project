"use client";

import { useEffect, useRef, useState } from "react";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useTextToSpeech } from "@/hooks/useTextToSpeech";
import { useSessions, type MeetingSession } from "@/hooks/useSessions";
import { useTheme } from "@/components/ThemeProvider";

type InputMode = "record" | "upload";

export default function Home() {
  const { isRecording, audioBlob, startRecording, stopRecording, reset } = useMediaRecorder();
  const tts = useTextToSpeech();
  const { theme, toggle } = useTheme();
  const { sessions, save, remove } = useSessions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLElement>(null);

  // UI state
  const [inputMode, setInputMode] = useState<InputMode>("record");
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState("");

  // Meeting data
  const [meetingTitle, setMeetingTitle] = useState("");
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState("");
  const [actionItems, setActionItems] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<string[]>([]);

  // Processing state
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);

  // Default meeting title on first load
  useEffect(() => {
    const d = new Date();
    setMeetingTitle(
      `Meeting — ${d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
    );
  }, []);

  // Recording timer
  useEffect(() => {
    if (!isRecording) { setRecordingTime(0); return; }
    const id = setInterval(() => setRecordingTime((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  // Auto-transcribe when recording stops
  useEffect(() => {
    if (audioBlob) runTranscription(audioBlob);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioBlob]);

  // ── Core actions ──────────────────────────────────────────────

  async function runTranscription(source: Blob | File) {
    setIsTranscribing(true);
    setError("");
    setAnnouncement("Transcribing audio, please wait.");
    try {
      const form = new FormData();
      const name = source instanceof File ? source.name : "recording.webm";
      form.append("audio", source, name);
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transcription failed.");
      setTranscript((prev) => {
        const next = prev ? `${prev} ${data.text}` : data.text;
        const wc = next.trim().split(/\s+/).length;
        setAnnouncement(`Transcription complete — ${wc} words.`);
        return next;
      });
      setSavedId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transcription failed.";
      setError(msg);
      setAnnouncement(`Error: ${msg}`);
    } finally {
      setIsTranscribing(false);
    }
  }

  async function handleMicClick() {
    setError("");
    tts.stop();
    if (isRecording) {
      stopRecording();
      setAnnouncement("Recording stopped. Transcribing…");
      return;
    }
    reset();
    try {
      await startRecording();
      setAnnouncement("Recording started. Speak now.");
    } catch {
      const msg = "Microphone access denied. Allow microphone permissions and try again.";
      setError(msg);
      setAnnouncement(msg);
    }
  }

  function handleFileSelect(file: File) {
    if (file.size > 25 * 1024 * 1024) {
      setError("File too large. Maximum size is 25 MB.");
      return;
    }
    setUploadedFileName(file.name);
    setError("");
    runTranscription(file);
  }

  async function handleAnalyze() {
    if (!transcript.trim()) return;
    setIsAnalyzing(true);
    setError("");
    setAnnouncement("Analyzing meeting with AI…");
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed.");
      setSummary(data.summary ?? "");
      setActionItems(data.actionItems ?? []);
      setDecisions(data.decisions ?? []);
      setAnnouncement("AI analysis complete.");
      setSavedId(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Analysis failed.";
      setError(msg);
      setAnnouncement(`Error: ${msg}`);
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleSave() {
    const id = savedId ?? Date.now().toString();
    const session: MeetingSession = {
      id,
      title: meetingTitle || "Untitled Meeting",
      date: new Date().toISOString(),
      transcript,
      wordCount: transcript.trim().split(/\s+/).length,
      summary: summary || undefined,
      actionItems: actionItems.length ? actionItems : undefined,
      decisions: decisions.length ? decisions : undefined,
    };
    save(session);
    setSavedId(id);
    setAnnouncement("Meeting saved.");
  }

  function handleExport() {
    const lines: string[] = [
      "MEETING NOTES",
      "=============",
      `Title: ${meetingTitle || "Untitled Meeting"}`,
      `Date:  ${new Date().toLocaleString()}`,
      "",
      "TRANSCRIPT",
      "----------",
      transcript,
    ];
    if (summary) {
      lines.push("", "AI SUMMARY", "----------", summary);
    }
    if (actionItems.length) {
      lines.push("", "ACTION ITEMS", "------------", ...actionItems.map((i) => `• ${i}`));
    }
    if (decisions.length) {
      lines.push("", "KEY DECISIONS", "-------------", ...decisions.map((d) => `• ${d}`));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(meetingTitle || "meeting-notes").replace(/[^a-z0-9]/gi, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setAnnouncement("Meeting notes exported.");
  }

  function handleCopy() {
    if (!transcript) return;
    navigator.clipboard.writeText(transcript);
    setCopied(true);
    setAnnouncement("Transcript copied to clipboard.");
    setTimeout(() => setCopied(false), 2000);
  }

  function handleNew() {
    setTranscript(""); setSummary(""); setActionItems([]); setDecisions([]);
    setError(""); setUploadedFileName(""); setSavedId(null);
    tts.stop(); reset();
    const d = new Date();
    setMeetingTitle(
      `Meeting — ${d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
    );
    setAnnouncement("Started a new meeting.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleLoadSession(s: MeetingSession) {
    setMeetingTitle(s.title);
    setTranscript(s.transcript);
    setSummary(s.summary ?? "");
    setActionItems(s.actionItems ?? []);
    setDecisions(s.decisions ?? []);
    setSavedId(s.id);
    setError("");
    tts.stop();
    setAnnouncement(`Loaded: ${s.title}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ── Derived values ────────────────────────────────────────────
  const wordCount   = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const hasAnalysis = !!(summary || actionItems.length || decisions.length);
  const ttsActive   = tts.isSpeaking || tts.isPaused;
  const fmt = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  // ── Render ────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--text-primary)]">

      {/* Screen reader live region */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {/* Skip link */}
      <a href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4
                   focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg
                   focus:bg-accent focus:text-[#0b0f14] focus:font-semibold">
        Skip to main content
      </a>

      {/* ── Header ─────────────────────────────────────────────── */}
      <header role="banner"
        className="sticky top-0 z-10 border-b border-[var(--surface-border)]
                   bg-[var(--surface-glass)] backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
              <MicIcon className="w-4 h-4 text-[#0b0f14]" />
            </div>
            <span className="font-semibold text-[15px] tracking-tight">VoiceScribe</span>
          </div>

          <div className="flex items-center gap-2">
            {sessions.length > 0 && (
              <button
                onClick={() => historyRef.current?.scrollIntoView({ behavior: "smooth" })}
                aria-label={`View ${sessions.length} past ${sessions.length === 1 ? "meeting" : "meetings"}`}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg
                           border border-[var(--surface-border)] bg-[var(--surface-light)]
                           text-[var(--text-muted)] hover:text-[var(--text-primary)]
                           hover:bg-[var(--surface-border)] transition-colors"
              >
                <ClockIcon className="w-3.5 h-3.5" />
                <span>{sessions.length}</span>
              </button>
            )}
            <button
              onClick={toggle}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="w-9 h-9 rounded-lg border border-[var(--surface-border)]
                         bg-[var(--surface-light)] hover:bg-[var(--surface-border)]
                         flex items-center justify-center transition-colors"
            >
              {theme === "dark"
                ? <SunIcon className="w-4 h-4 text-[var(--text-muted)]" />
                : <MoonIcon className="w-4 h-4 text-[var(--text-muted)]" />}
            </button>
          </div>
        </div>
      </header>

      {/* ── Main ───────────────────────────────────────────────── */}
      <main id="main-content"
        className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-5">

        {/* Meeting title */}
        <div>
          <label htmlFor="meeting-title" className="sr-only">Meeting title</label>
          <input
            id="meeting-title"
            type="text"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            placeholder="Meeting title…"
            className="w-full text-xl sm:text-2xl font-bold bg-transparent border-none
                       text-[var(--text-primary)] placeholder:text-[var(--text-subtle)]
                       focus:outline-none focus:ring-0 pb-1"
          />
          <div className="h-px bg-[var(--surface-border)] mt-1" />
        </div>

        {/* ── Input card ─────────────────────────────────────── */}
        <section aria-label="Record or upload audio"
          className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl overflow-hidden"
          style={{ boxShadow: "var(--shadow-md)" }}>

          {/* Tabs */}
          <div className="flex border-b border-[var(--surface-border)]">
            {(["record", "upload"] as InputMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setInputMode(mode)}
                aria-pressed={inputMode === mode}
                className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium
                            transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset
                            focus-visible:ring-accent/40
                            ${inputMode === mode
                              ? "text-accent border-b-2 border-accent bg-accent/5"
                              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
              >
                {mode === "record" ? <MicIcon className="w-4 h-4" /> : <UploadIcon className="w-4 h-4" />}
                {mode === "record" ? "Record" : "Upload File"}
              </button>
            ))}
          </div>

          {/* Record tab */}
          {inputMode === "record" && (
            <div className="flex flex-col items-center gap-5 p-8 sm:p-10">
              <button
                onClick={handleMicClick}
                aria-label={isRecording ? "Stop recording" : "Start recording"}
                aria-pressed={isRecording}
                className={`flex items-center justify-center w-[88px] h-[88px] rounded-full
                            transition-all duration-200 select-none
                            focus:outline-none focus-visible:ring-4 focus-visible:ring-accent/30
                            ${isRecording
                              ? "bg-red-500 recording-pulse"
                              : "bg-accent hover:brightness-110 active:scale-95"}`}
              >
                {isRecording
                  ? <StopIcon className="w-8 h-8 text-white" />
                  : <MicIcon className="w-10 h-10 text-[#0b0f14]" />}
              </button>

              <div role="status" aria-live="polite" aria-atomic="true"
                className="h-7 flex items-center justify-center">
                {isRecording && (
                  <div className="flex items-center gap-3 text-sm">
                    <div className="flex items-end gap-[3px] h-4" aria-hidden="true">
                      {[0, 0.1, 0.2, 0.3, 0.15, 0.05].map((d, i) => (
                        <span key={i} className="wave-bar w-[3px] h-full rounded-full bg-red-400 origin-bottom"
                          style={{ animationDelay: `${d}s` }} />
                      ))}
                    </div>
                    <span className="font-semibold text-red-400 tabular-nums">{fmt(recordingTime)}</span>
                    <span className="text-[var(--text-muted)]">— tap to stop</span>
                  </div>
                )}
                {!isRecording && isTranscribing && (
                  <div className="flex items-center gap-2.5 text-sm text-accent">
                    <Spinner /><span>Transcribing…</span><Equalizer />
                  </div>
                )}
                {!isRecording && !isTranscribing && !error && (
                  <span className="text-sm text-[var(--text-muted)]">Tap the mic to start recording</span>
                )}
                {error && (
                  <div className="flex items-center gap-2 text-sm text-red-400" role="alert">
                    <AlertIcon className="w-4 h-4 flex-shrink-0" /><span>{error}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Upload tab */}
          {inputMode === "upload" && (
            <div className="p-6">
              <div
                role="button"
                tabIndex={0}
                aria-label="Drop an audio file or click to browse"
                onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault(); setIsDragging(false);
                  const f = e.dataTransfer.files[0];
                  if (f) handleFileSelect(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer
                            transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40
                            ${isDragging
                              ? "border-accent bg-accent/5"
                              : "border-[var(--surface-border)] hover:border-accent/50 hover:bg-[var(--surface-light)]"}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,video/mp4"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
                />
                {isTranscribing ? (
                  <div className="flex flex-col items-center gap-3 text-accent">
                    <Spinner />
                    <span className="text-sm">Transcribing <span className="font-medium">{uploadedFileName}</span>…</span>
                  </div>
                ) : (
                  <>
                    <UploadIcon className="w-8 h-8 text-[var(--text-subtle)] mx-auto mb-3" />
                    {uploadedFileName ? (
                      <p className="text-sm text-accent font-medium">{uploadedFileName}</p>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-[var(--text-primary)] mb-1">
                          Drop an audio file here
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          or click to browse — MP3 · WAV · MP4 · M4A · WEBM · max 25 MB
                        </p>
                      </>
                    )}
                  </>
                )}
              </div>
              {error && (
                <div className="flex items-center gap-2 text-sm text-red-400 mt-3" role="alert">
                  <AlertIcon className="w-4 h-4 flex-shrink-0" /><span>{error}</span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ── Transcript card ─────────────────────────────────── */}
        {(transcript || isTranscribing) && (
          <section aria-label="Transcript"
            className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl overflow-hidden"
            style={{ boxShadow: "var(--shadow-md)" }}>

            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--surface-border)]">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xs font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                  Transcript
                </h2>
                {wordCount > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--surface-light)] text-[var(--text-muted)]">
                    {wordCount} {wordCount === 1 ? "word" : "words"}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-0.5">
                <ToolbarBtn
                  onClick={handleAnalyze}
                  disabled={!transcript || isAnalyzing || transcript.trim().length < 30}
                  title="Analyze with AI"
                  highlight
                >
                  {isAnalyzing
                    ? <Spinner />
                    : <SparklesIcon className="w-3.5 h-3.5" />}
                  <span>{isAnalyzing ? "Analyzing…" : "Analyze"}</span>
                </ToolbarBtn>

                {tts.isSupported && (
                  <ToolbarBtn
                    onClick={() => ttsActive ? tts.stop() : tts.speak(transcript)}
                    disabled={!transcript}
                    title={ttsActive ? "Stop reading" : "Read transcript aloud"}
                  >
                    <Volume2Icon className="w-3.5 h-3.5" />
                    <span>{ttsActive ? "Stop" : "Listen"}</span>
                  </ToolbarBtn>
                )}

                <ToolbarBtn onClick={handleCopy} disabled={!transcript} title="Copy">
                  {copied
                    ? <CheckIcon className="w-3.5 h-3.5 text-accent" />
                    : <CopyIcon className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied!" : "Copy"}</span>
                </ToolbarBtn>
              </div>
            </div>

            <textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              aria-label="Transcript — editable"
              placeholder="Transcript will appear here…"
              className="w-full min-h-[200px] resize-y bg-transparent px-4 py-4
                         text-sm leading-relaxed text-[var(--text-primary)]
                         placeholder:text-[var(--text-subtle)] focus:outline-none
                         focus:ring-1 focus:ring-inset focus:ring-accent/30"
            />

            {/* TTS controls */}
            {ttsActive && (
              <div role="region" aria-label="Read aloud controls"
                className="px-4 py-3 border-t border-[var(--surface-border)] flex items-center gap-3 bg-accent/5">
                {!tts.isPaused && (
                  <div className="flex items-end gap-[3px] h-4 flex-shrink-0" aria-hidden="true">
                    {[0, 0.13, 0.26, 0.39, 0.19].map((d, i) => (
                      <span key={i} className="read-bar w-[3px] h-full rounded-full bg-accent origin-bottom"
                        style={{ animationDelay: `${d}s` }} />
                    ))}
                  </div>
                )}
                <span className="text-xs text-[var(--text-muted)] flex-1">
                  {tts.isPaused ? "Paused" : "Reading aloud…"}
                </span>
                {tts.isPaused
                  ? <button onClick={() => tts.resume()} aria-label="Resume"
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg
                                 bg-accent/10 text-accent hover:bg-accent/20 transition-colors">
                      <PlayIcon className="w-3.5 h-3.5" /> Resume
                    </button>
                  : <button onClick={() => tts.pause()} aria-label="Pause"
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg
                                 bg-[var(--surface-light)] text-[var(--text-muted)]
                                 hover:text-[var(--text-primary)] transition-colors">
                      <PauseIcon className="w-3.5 h-3.5" /> Pause
                    </button>}
                <button onClick={() => tts.stop()} aria-label="Stop reading"
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg
                             text-red-400 hover:bg-red-400/10 transition-colors">
                  <XIcon className="w-3.5 h-3.5" /> Stop
                </button>
              </div>
            )}

            {transcript && (
              <div className="px-4 py-2.5 border-t border-[var(--surface-border)] flex justify-between">
                <span className="text-xs text-[var(--text-subtle)]">{transcript.length} characters</span>
                <span className="text-xs text-[var(--text-subtle)]">Editable</span>
              </div>
            )}
          </section>
        )}

        {/* ── AI Analysis card ────────────────────────────────── */}
        {hasAnalysis && (
          <section aria-label="AI meeting analysis"
            className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl overflow-hidden"
            style={{ boxShadow: "var(--shadow-md)" }}>

            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--surface-border)]">
              <SparklesIcon className="w-4 h-4 text-accent" />
              <h2 className="text-xs font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                AI Meeting Analysis
              </h2>
            </div>

            <div className="p-4 sm:p-5 space-y-5">
              {/* Summary */}
              {summary && (
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                    Summary
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-primary)]">{summary}</p>
                </div>
              )}

              {/* Action Items + Decisions side by side */}
              {(actionItems.length > 0 || decisions.length > 0) && (
                <div className="grid sm:grid-cols-2 gap-5">
                  {actionItems.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2.5">
                        Action Items
                      </h3>
                      <ul className="space-y-2" aria-label="Action items">
                        {actionItems.map((item, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-sm">
                            <span className="mt-1 w-4 h-4 rounded-full bg-accent/15 text-accent flex items-center
                                             justify-center flex-shrink-0 text-[10px] font-bold">
                              {i + 1}
                            </span>
                            <span className="text-[var(--text-primary)] leading-relaxed">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {decisions.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-2.5">
                        Key Decisions
                      </h3>
                      <ul className="space-y-2" aria-label="Key decisions">
                        {decisions.map((item, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-sm">
                            <CheckIcon className="mt-0.5 w-4 h-4 text-accent flex-shrink-0" />
                            <span className="text-[var(--text-primary)] leading-relaxed">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ── Action buttons ──────────────────────────────────── */}
        {transcript && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button onClick={handleSave}
              aria-label="Save meeting"
              className={`flex items-center gap-2 text-sm px-4 py-2 rounded-lg font-medium
                          transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40
                          ${savedId
                            ? "bg-accent/10 text-accent border border-accent/30"
                            : "bg-accent text-[#0b0f14] hover:brightness-110 active:scale-95"}`}>
              <SaveIcon className="w-4 h-4" />
              {savedId ? "Saved ✓" : "Save Meeting"}
            </button>

            <button onClick={handleExport}
              aria-label="Export meeting notes"
              className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg font-medium
                         border border-[var(--surface-border)] bg-[var(--surface-light)]
                         text-[var(--text-primary)] hover:bg-[var(--surface-border)]
                         transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
              <DownloadIcon className="w-4 h-4" />
              Export Report
            </button>

            <button onClick={handleNew}
              aria-label="Start a new meeting"
              className="flex items-center gap-2 text-sm px-4 py-2 rounded-lg
                         text-[var(--text-muted)] hover:text-[var(--text-primary)]
                         hover:bg-[var(--surface-light)] transition-colors
                         focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
              <PlusIcon className="w-4 h-4" />
              New Meeting
            </button>
          </div>
        )}

        {/* ── Past meetings ───────────────────────────────────── */}
        {sessions.length > 0 && (
          <section ref={historyRef} aria-label="Past meetings" className="pt-4">
            <h2 className="text-sm font-semibold text-[var(--text-muted)] uppercase tracking-widest mb-4">
              Past Meetings ({sessions.length})
            </h2>
            <div className="space-y-2.5">
              {sessions.map((s) => (
                <div key={s.id}
                  className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-xl
                             px-4 py-3.5 flex items-start gap-3"
                  style={{ boxShadow: "var(--shadow)" }}>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">{s.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-[var(--text-muted)]">
                        {new Date(s.date).toLocaleDateString("en-US", {
                          month: "short", day: "numeric", year: "numeric",
                        })}
                      </span>
                      <span className="text-xs text-[var(--text-subtle)]">·</span>
                      <span className="text-xs text-[var(--text-muted)]">{s.wordCount} words</span>
                      {(s.summary || s.actionItems?.length) && (
                        <>
                          <span className="text-xs text-[var(--text-subtle)]">·</span>
                          <span className="text-xs text-accent flex items-center gap-1">
                            <SparklesIcon className="w-3 h-3" /> AI notes
                          </span>
                        </>
                      )}
                    </div>
                    {s.summary && (
                      <p className="text-xs text-[var(--text-muted)] mt-1.5 line-clamp-2 leading-relaxed">
                        {s.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => handleLoadSession(s)}
                      aria-label={`Load ${s.title}`}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--surface-light)]
                                 text-[var(--text-muted)] hover:text-[var(--text-primary)]
                                 hover:bg-[var(--surface-border)] transition-colors">
                      Load
                    </button>
                    <button onClick={() => remove(s.id)}
                      aria-label={`Delete ${s.title}`}
                      className="p-1.5 rounded-lg text-[var(--text-subtle)]
                                 hover:text-red-400 hover:bg-red-400/10 transition-colors">
                      <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="text-center text-xs text-[var(--text-subtle)] pb-2 leading-relaxed">
          Works with screen readers · Processed server-side · Your API key is never sent to the browser.
        </p>
      </main>

      {/* ── Footer ─────────────────────────────────────────────── */}
      <footer role="contentinfo" className="border-t border-[var(--surface-border)] py-5">
        <p className="text-center text-xs text-[var(--text-muted)]">
          Built with{" "}
          <span className="text-[var(--text-primary)] font-medium">Next.js</span>,{" "}
          <span className="text-[var(--text-primary)] font-medium">TypeScript</span>,{" "}
          <span className="text-[var(--text-primary)] font-medium">Tailwind CSS</span>
          {" "}&amp;{" "}
          <span className="text-accent font-medium">Groq API</span>
        </p>
      </footer>
    </div>
  );
}

/* ── Toolbar button ──────────────────────────────────────────── */

function ToolbarBtn({
  children, onClick, disabled, title, danger = false, highlight = false,
}: {
  children: React.ReactNode; onClick: () => void; disabled: boolean;
  title: string; danger?: boolean; highlight?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled} title={title}
      className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg
                  transition-colors disabled:opacity-35 disabled:cursor-not-allowed
                  ${danger
                    ? "text-red-400 hover:bg-red-400/10 disabled:hover:bg-transparent"
                    : highlight
                      ? "text-accent hover:bg-accent/10 disabled:hover:bg-transparent"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-light)]"}`}>
      {children}
    </button>
  );
}

/* ── Icons ───────────────────────────────────────────────────── */

function MicIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="23" />
      <line x1="8" x2="16" y1="23" y2="23" />
    </svg>
  );
}
function StopIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="5" y="5" width="14" height="14" rx="2.5" />
    </svg>
  );
}
function SunIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  );
}
function MoonIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}
function UploadIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}
function SparklesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z" />
      <path d="M5 3v4M3 5h4M19 17v4M17 19h4" />
    </svg>
  );
}
function Volume2Icon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}
function CopyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}
function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
function TrashIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}
function AlertIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
function SaveIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}
function PlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" className={className} aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}
function ClockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}
function PauseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}
function PlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}
function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" className={className} aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
function Spinner() {
  return (
    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
      <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
function Equalizer() {
  return (
    <div className="flex items-end gap-[3px] h-3.5" aria-hidden="true">
      {[0, 0.12, 0.24, 0.36].map((d, i) => (
        <span key={i} className="eq-bar w-[3px] h-full rounded-full bg-accent origin-bottom"
          style={{ animationDelay: `${d}s` }} />
      ))}
    </div>
  );
}
