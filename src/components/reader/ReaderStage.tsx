"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, type CSSProperties } from "react";
import { useReadingSpeed } from "@/hooks/useReadingSpeed";
import { useTeleprompter } from "@/hooks/useTeleprompter";
import type { Passage } from "@/lib/schemas/passage";
import { groupByParagraph, tokenize } from "@/lib/teleprompter/tokenize";
import { Countdown } from "./Countdown";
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

/**
 * Composition root for reading (ARCHITECTURE.md §3.1). Render it with
 * `key={passage.id}` so each passage gets a fresh engine and countdown.
 */
export function ReaderStage({ passage, topicName, topicColor, subtopicName }: Props) {
  const router = useRouter();
  const [wpm, setWpm] = useReadingSpeed();
  const paragraphs = useMemo(() => groupByParagraph(tokenize(passage.paragraphs)), [passage.paragraphs]);

  const { viewportRef, textRef, lineRef, barRef, status, count, toggle, restart } = useTeleprompter({
    wpm,
    onExit: () => router.push("/"),
  });

  return (
    <section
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
        <Teleprompter ref={textRef} title={passage.title} paragraphs={paragraphs} />
        <div className={styles.readingLine} ref={lineRef} aria-hidden="true" />
        {status === "countdown" && <Countdown value={count} />}
      </div>

      <ReaderControls status={status} wpm={wpm} onToggle={toggle} onRestart={restart} onSpeed={setWpm} />
    </section>
  );
}
