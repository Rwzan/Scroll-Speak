"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_WPM, isWpm, type Wpm } from "@/lib/teleprompter/timing";

/** Same localStorage key as the legacy app, so a saved speed carries over. */
const KEY = "wpm";
const listeners = new Set<() => void>();
/** Fallback when localStorage is unavailable (private mode, sandboxed iframe). */
let memory: Wpm | null = null;

function read(): Wpm {
  try {
    const value = Number(window.localStorage.getItem(KEY));
    if (isWpm(value)) return value;
  } catch {
    // storage blocked: fall through to memory
  }
  return memory ?? DEFAULT_WPM;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Reading speed in words per minute, persisted in localStorage under "wpm". */
export function useReadingSpeed(): [Wpm, (wpm: Wpm) => void] {
  const wpm = useSyncExternalStore(subscribe, read, () => DEFAULT_WPM);
  const setWpm = useCallback((next: Wpm) => {
    memory = next;
    try {
      window.localStorage.setItem(KEY, String(next));
    } catch {
      // Not persisted; `memory` still applies it for this page.
    }
    listeners.forEach((l) => l());
  }, []);
  return [wpm, setWpm];
}
