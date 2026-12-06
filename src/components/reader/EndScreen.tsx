import { useId } from "react";
import type { VocabEntry } from "@/lib/schemas/passage";
import { VocabularyCard } from "./VocabularyCard";
import styles from "./reader.module.css";

type Props = {
  vocabulary: VocabEntry[];
  /** Words recognised by "Check me" (0 if it was not used). */
  saidCount: number;
  wordCount: number;
  onSpeak: (term: string) => void;
  onNext: () => void;
  onAgain: () => void;
  onBack: () => void;
};

const NUMBER_WORDS: Record<number, string> = { 3: "three", 4: "four", 5: "five" };

/** The legacy end-screen message, with the vocabulary count spelled out. */
export function endMessage(saidCount: number, wordCount: number, vocabCount: number): string {
  const n = NUMBER_WORDS[vocabCount] ?? String(vocabCount);
  return saidCount > 0
    ? `You said ${saidCount} of ${wordCount} words clearly. Here are ${n} words from the paragraph:`
    : `Here are ${n} useful words from the paragraph. Tap the speaker to hear them.`;
}

/**
 * "Well read": shown after the last line. Phase 6 adds the comprehension
 * question here.
 */
export function EndScreen({ vocabulary, saidCount, wordCount, onSpeak, onNext, onAgain, onBack }: Props) {
  // Unique per instance: Next.js can keep several reader pages in the DOM (hidden).
  const titleId = useId();
  return (
    <div className={styles.end} role="region" aria-labelledby={titleId}>
      <div className={styles.endInner}>
        <h2 id={titleId} className={styles.endTitle}>
          Well read
        </h2>
        <p className={styles.endMessage}>{endMessage(saidCount, wordCount, vocabulary.length)}</p>
        <div className={styles.vocab}>
          {vocabulary.map((entry) => (
            <VocabularyCard key={entry.term} entry={entry} onSpeak={onSpeak} />
          ))}
        </div>
        <div className={styles.endActions}>
          {/* Focused when the screen appears, as in the legacy app ($("eNext").focus()). */}
          <button type="button" className={`${styles.endButton} ${styles.endPrimary}`} onClick={onNext} autoFocus>
            New passage
          </button>
          <button type="button" className={styles.endButton} onClick={onAgain}>
            Read it again
          </button>
          <button type="button" className={styles.endButton} onClick={onBack}>
            Back to the library
          </button>
        </div>
      </div>
    </div>
  );
}
