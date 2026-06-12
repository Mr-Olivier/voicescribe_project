"use client";

import { useState, useEffect, useCallback } from "react";

export interface MeetingSession {
  id: string;
  title: string;
  date: string;
  transcript: string;
  wordCount: number;
  summary?: string;
  actionItems?: string[];
  decisions?: string[];
}

const KEY = "voicescribe_sessions";

export function useSessions() {
  const [sessions, setSessions] = useState<MeetingSession[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setSessions(JSON.parse(raw));
    } catch {}
  }, []);

  const save = useCallback((session: MeetingSession) => {
    setSessions((prev) => {
      const next = [session, ...prev.filter((s) => s.id !== session.id)];
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const remove = useCallback((id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return { sessions, save, remove };
}
