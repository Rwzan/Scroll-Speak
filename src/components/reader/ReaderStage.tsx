"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { useReadingSpeed } from "@/hooks/useReadingSpeed";
import { useSpeechRecognition, type RecognitionProblem } from "@/hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { useTeleprompter } from "@/hooks/useTeleprompter";
import type { Passage } from "@/lib/schemas/passage";
import { groupByParagraph, speakableWord, tokenize } from "@/lib/teleprompter/tokenize";
import { Countdown } from "./Countdown";
import { SPEECH_MESSAGES } from "./messages";
import { ProgressBar } from "./ProgressBar";
import { ReaderControls } from "./ReaderControls";
import { Teleprompter } from "./Teleprompter";
import styles from "./reader.module.css";

type Props = {
  passage: Passage;
  topicName: string;
  topicColor: string;
  subtopicName?: string;
};

/** Legacy speech rates. */
const WORD_RATE = 0.8;
const PASSAGE_RATE = 0.95;

/**
 * Composition root for reading (ARCHITECTURE.md §3.1). Render it with
 * `key={passage.id}` so each passage gets a fresh engine, countdown and
 * speech state.
 */
export function ReaderStage({ passage, topicName, topicColor, subtopicName }: Props) {
  const router = useRouter();
  const [wpm, setWpm] = useReadingSpeed();
  const tokens = useMemo(() => tokenize(passage.paragraphs), [passage.paragraphs]);
  const paragraphs = useMemo(() => groupByParagraph(tokens), [tokens]);
  const words = useMemo(() => tokens.map((t) => t.normalized), [tokens]);

  const { speak, cancel: cancelSpeech } = useSpeechSynthesis();
  /** "Listen" (the whole passage) is playing. Tapping a single word does not count. */
  const [listeningToPassage, setListeningToPassage] = useState(false);

  // Words recognised by "Check me". Marked straight on the spans (data-said),
  // like the engine's highlighting; the set is kept for the end screen (Phase 4).
  const said = useRef(new Set<number>());
  const stageRef = useRef<HTMLElement>(null);

  const markSaid = useCallback((indices: number[]) => {
    for (const i of indices) {
      said.current.add(i);
      stageRef.current?.querySelector(`[data-i="${i}"]`)?.setAttribute("data-said", "");
    }
  }, []);

  const showProblem = useCallback((problem: RecognitionProblem) => {
    toast.error(SPEECH_MESSAGES.recognition[problem]);
  }, []);

  const {
    listening: checking,
    start: startChecking,
    stop: stopChecking,
    reset: resetChecking,
  } = useSpeechRecognition({ words, onMatch: markSaid, onProblem: showProblem });

  /** Restart (button or R): stop speech and forget what was said, as the legacy stopAll() did. */
  const handleRestart = useCallback(() => {
    cancelSpeech();
    setListeningToPassage(false);
    resetChecking();
    said.current.clear();
    stageRef.current?.querySelectorAll("[data-said]").forEach((el) => el.removeAttribute("data-said"));
  }, [cancelSpeech, resetChecking]);

  const { viewportRef, textRef, lineRef, barRef, status, count, toggle, pause, restart } = useTeleprompter({
    wpm,
    onExit: () => router.push("/"),
    onRestart: handleRestart,
  });

  const handleWordTap = useCallback(
    (index: number) => {
      const word = speakableWord(tokens[index]?.text ?? "");
      if (!word) return;
      pause();
      setListeningToPassage(false); // tapping a word replaces "Listen"
      if (!speak(word, { rate: WORD_RATE })) toast.error(SPEECH_MESSAGES.cannotSpeak);
    },
    [tokens, pause, speak],
  );

  const handleListen = () => {
    if (listeningToPassage) {
      cancelSpeech();
      setListeningToPassage(false);
      pause();
      return;
    }
    pause();
    const ok = speak(passage.paragraphs.join("\n\n"), {
      rate: PASSAGE_RATE,
      onEnd: () => setListeningToPassage(false),
    });
    if (ok) setListeningToPassage(true);
    else toast.error(SPEECH_MESSAGES.cannotSpeak);
  };

  const handleCheckMe = () => {
    if (checking) stopChecking();
    else if (startChecking()) toast(SPEECH_MESSAGES.listening);
  };

  return (
    <section
      ref={stageRef}
      className={styles.stage}
      style={{ "--c": topicColor } as CSSProperties}
      aria-label="Reading stage"
      data-status={status}
    >
      <div className={`${styles.ornament} ${styles.left}`} aria-hidden="true" />
      <div className={`${styles.ornament} ${styles.right}`} aria-hidden="true" />

      <header className={styles.topbar}>
        <span className={styles.where}>
          <em>{topicName}</em>
          {subtopicName && <> · {subtopicName}</>}
        </span>
        <span className={styles.spacer} />
        <Link href="/" className={styles.close} aria-label="Back to topics">
          ×
        </Link>
      </header>

      <ProgressBar ref={barRef} />

      <div className={styles.viewport} ref={viewportRef}>
        <Teleprompter ref={textRef} title={passage.title} paragraphs={paragraphs} onWordTap={handleWordTap} />
        <div className={styles.readingLine} ref={lineRef} aria-hidden="true" />
        {status === "countdown" && <Countdown value={count} />}
      </div>

      <ReaderControls status={status} wpm={wpm} onToggle={toggle} onRestart={restart} onSpeed={setWpm}>
        <button
          type="button"
          onClick={handleListen}
          className={listeningToPassage ? styles.active : undefined}
          aria-pressed={listeningToPassage}
          aria-label="Listen"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6" />
          </svg>
          <span className={styles.label}>Listen</span>
        </button>
        <button
          type="button"
          onClick={handleCheckMe}
          className={checking ? styles.active : undefined}
          aria-pressed={checking}
          aria-label="Check me"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
          <span className={styles.label}>Check me</span>
        </button>
      </ReaderControls>
    </section>
  );
}
