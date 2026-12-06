"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SpokenWordTracker } from "@/lib/speech/matchWords";

/** Why "Check me" could not run, for the UI to explain. */
export type RecognitionProblem = "unsupported" | "blocked" | "no-microphone" | "network" | "unavailable";

type Options = {
  /** Normalised tokens of the passage (Token.normalized), in order. Read once per mount. */
  words: readonly string[];
  /** Newly matched token indices. */
  onMatch: (indices: number[]) => void;
  onProblem: (problem: RecognitionProblem) => void;
};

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

/**
 * "Check me": browser speech recognition matched against the passage
 * (ARCHITECTURE.md §3.4). Chrome stops recognition by itself after a
 * silence; while the user has it switched on it is restarted, as in the
 * legacy app. Stopped on unmount. Mount with `key={passage.id}`.
 */
export function useSpeechRecognition({ words, onMatch, onProblem }: Options) {
  const [listening, setListening] = useState(false);
  const [tracker] = useState(() => new SpokenWordTracker(words));
  const recognition = useRef<SpeechRecognition | null>(null);
  /** True while the user has "Check me" switched on. */
  const wanted = useRef(false);

  // Latest callbacks, so recognition handlers never call stale ones.
  const callbacks = useRef({ onMatch, onProblem });
  useEffect(() => {
    callbacks.current = { onMatch, onProblem };
  });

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

  /** Returns true if recognition started. Problems found later (e.g. permission denied) arrive through onProblem. */
  const start = useCallback((): boolean => {
    const Recognition = recognitionConstructor();
    if (!Recognition) {
      callbacks.current.onProblem("unsupported");
      return false;
    }
    try {
      const rec = new Recognition();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const matched = tracker.ingest(i, result[0]?.transcript ?? "", result.isFinal);
          if (matched.length) callbacks.current.onMatch(matched);
        }
      };
      rec.onerror = (event) => {
        const problem = problemFor(event.error);
        if (!problem) return;
        stop();
        callbacks.current.onProblem(problem);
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
      return true;
    } catch {
      stop();
      callbacks.current.onProblem("unavailable");
      return false;
    }
  }, [tracker, stop]);

  /** Forget what was matched (restart). Keeps listening if it was on. */
  const reset = useCallback(() => tracker.reset(), [tracker]);

  useEffect(() => stop, [stop]);

  return { listening, start, stop, reset };
}
