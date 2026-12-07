"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type SpeakOptions = {
  /** Speech rate. 0.8 for single words, 0.95 for the passage. */
  rate?: number;
  /** Called when this utterance finishes, fails or is cancelled. */
  onEnd?: () => void;
  /**
   * Called as each word starts, with its character offset in `text`
   * (the utterance's `boundary` events). Not every voice reports them:
   * many network voices don't, so treat this as an enhancement.
   */
  onWord?: (charIndex: number) => void;
};

let cachedVoice: SpeechSynthesisVoice | null | undefined;

/** First en-US voice. Voices can load late, so this is re-read on `voiceschanged`. */
function englishVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice === undefined || cachedVoice === null) {
    cachedVoice = window.speechSynthesis.getVoices().find((v) => /^en(-|_)US/i.test(v.lang)) ?? null;
  }
  return cachedVoice;
}

const noSubscribe = () => () => {};
const isSupported = () => typeof window.speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";

/**
 * Text-to-speech (ARCHITECTURE.md §3.4).
 * `supported` is false on the server and in browsers without speech synthesis;
 * `speak` returns false when it could not start. Speech is cancelled on unmount.
 */
export function useSpeechSynthesis() {
  const supported = useSyncExternalStore(noSubscribe, isSupported, () => false);
  const [speaking, setSpeaking] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!isSupported()) return;
    const synth = window.speechSynthesis;
    const reset = () => (cachedVoice = undefined);
    synth.getVoices(); // starts loading voices in Chrome
    synth.addEventListener?.("voiceschanged", reset);
    return () => {
      synth.removeEventListener?.("voiceschanged", reset);
      current.current = null;
      setSpeaking(false);
      try {
        synth.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const cancel = useCallback(() => {
    current.current = null;
    setSpeaking(false);
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }, []);

  const speak = useCallback((text: string, { rate = 0.9, onEnd, onWord }: SpeakOptions = {}): boolean => {
    if (!isSupported()) return false;
    try {
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = rate;
      const voice = englishVoice();
      if (voice) utterance.voice = voice;

      const finish = () => {
        // Ignore the end event of an utterance that was replaced or cancelled.
        if (current.current !== utterance) return;
        current.current = null;
        setSpeaking(false);
        onEnd?.();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      if (onWord) {
        utterance.onboundary = (e) => {
          if (current.current === utterance && (e.name === "word" || !e.name)) onWord(e.charIndex);
        };
      }

      current.current = null; // so the cancelled one's end event is ignored
      synth.cancel();
      current.current = utterance;
      setSpeaking(true);
      synth.speak(utterance);
      return true;
    } catch {
      current.current = null;
      setSpeaking(false);
      return false;
    }
  }, []);

  return { supported, speaking, speak, cancel };
}
