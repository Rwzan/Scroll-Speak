"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SpokenWordTracker } from "@/lib/speech/matchWords";

/** Why "Check me" could not run, for the UI to explain. */
export type RecognitionProblem = "unsupported" | "blocked" | "no-microphone" | "network" | "unavailable";

/** A problem, with an id so the same problem twice is still two events (two messages). */
export type RecognitionError = { problem: RecognitionProblem; id: number };

const EMPTY: ReadonlySet<number> = new Set();

function recognitionConstructor(): SpeechRecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition;
}

function problemFor(error: SpeechRecognitionErrorCode): RecognitionProblem | null {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "blocked";
    case "audio-capture":
      return "no-microphone";
    case "network":
      return "network";
    default:
      return null; // "no-speech", "aborted", …: keep going; onend restarts
  }
}

const noSubscribe = () => () => {};
const isSupported = () => recognitionConstructor() !== undefined;

/**
 * "Check me": speech recognition matched against the passage (ARCHITECTURE.md §3.4).
 *
 * Returns `supported`, `listening`, `saidIndices` (token indices recognised so
 * far) and `error` (the latest problem), plus start / stop / reset.
 * Chrome stops recognition after a silence; while switched on it is restarted.
 * Stopped on unmount. Mount with `key={passage.id}` (words are read once).
 */
export function useSpeechRecognition({ words }: { words: readonly string[] }) {
  const supported = useSyncExternalStore(noSubscribe, isSupported, () => false);
  const [listening, setListening] = useState(false);
  const [saidIndices, setSaidIndices] = useState<ReadonlySet<number>>(EMPTY);
  const [error, setError] = useState<RecognitionError | null>(null);
  const [tracker] = useState(() => new SpokenWordTracker(words));
  const recognition = useRef<SpeechRecognition | null>(null);
  /** True while the user has "Check me" switched on. */
  const wanted = useRef(false);
  const errorId = useRef(0);

  const fail = useCallback((problem: RecognitionProblem) => {
    errorId.current += 1;
    setError({ problem, id: errorId.current });
  }, []);

  const stop = useCallback(() => {
    wanted.current = false;
    setListening(false);
    const rec = recognition.current;
    recognition.current = null;
    try {
      rec?.abort();
    } catch {
      // already stopped
    }
  }, []);

  /** Returns true if recognition started. Later problems (permission denied) arrive in `error`. */
  const start = useCallback((): boolean => {
    const Recognition = recognitionConstructor();
    if (!Recognition) {
      fail("unsupported");
      return false;
    }
    try {
      const rec = new Recognition();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        const matched: number[] = [];
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          matched.push(...tracker.ingest(i, result[0]?.transcript ?? "", result.isFinal));
        }
        if (matched.length) setSaidIndices((prev) => new Set([...prev, ...matched]));
      };
      rec.onerror = (event) => {
        const problem = problemFor(event.error);
        if (!problem) return;
        stop();
        fail(problem);
      };
      rec.onend = () => {
        if (!wanted.current || recognition.current !== rec) return;
        tracker.newSession(); // the next session numbers its results from 0 again
        try {
          rec.start();
        } catch {
          stop();
        }
      };

      recognition.current = rec;
      wanted.current = true;
      tracker.newSession();
      rec.start();
      setListening(true);
      setError(null);
      return true;
    } catch {
      stop();
      fail("unavailable");
      return false;
    }
  }, [tracker, stop, fail]);

  /** Forget what was matched (restart). Keeps listening if it was on. */
  const reset = useCallback(() => {
    tracker.reset();
    setSaidIndices(EMPTY);
  }, [tracker]);

  useEffect(() => stop, [stop]);

  return { supported, listening, saidIndices, error, start, stop, reset };
}
