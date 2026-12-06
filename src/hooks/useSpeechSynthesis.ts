"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SpeakOptions = {
  /** Speech rate. Legacy values: 0.8 for single words, 0.95 for the passage. */
  rate?: number;
  /** Called when this utterance finishes, fails or is cancelled. */
  onEnd?: () => void;
};

let cachedVoice: SpeechSynthesisVoice | null | undefined;

/** First en-US voice, as in the legacy app. Voices can load late, so this is re-read on `voiceschanged`. */
function englishVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice === undefined || cachedVoice === null) {
    cachedVoice = window.speechSynthesis.getVoices().find((v) => /^en(-|_)US/i.test(v.lang)) ?? null;
  }
  return cachedVoice;
}

/**
 * Text-to-speech (ARCHITECTURE.md §3.4). `speak` returns false when the
 * browser cannot speak, so the caller can show a message. Any speech still
 * playing is cancelled when the component unmounts.
 */
export function useSpeechSynthesis() {
  const [speaking, setSpeaking] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) return;
    const reset = () => (cachedVoice = undefined);
    synth.getVoices(); // starts loading voices in Chrome
    synth.addEventListener?.("voiceschanged", reset);
    return () => {
      synth.removeEventListener?.("voiceschanged", reset);
      current.current = null;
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

  const speak = useCallback((text: string, { rate = 0.9, onEnd }: SpeakOptions = {}): boolean => {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === "undefined") return false;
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

  return { speak, cancel, speaking };
}
