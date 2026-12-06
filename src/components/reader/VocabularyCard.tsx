import type { VocabEntry } from "@/lib/schemas/passage";
import styles from "./reader.module.css";

type Props = {
  entry: VocabEntry;
  onSpeak: (term: string) => void;
};

/** One word from the passage: English term, Arabic translation, English meaning, and a speaker button. */
export function VocabularyCard({ entry, onSpeak }: Props) {
  return (
    <div className={styles.vocabCard}>
      <div className={styles.vocabHead}>
        <b className={styles.vocabTerm} lang="en">
          {entry.term}
        </b>
        <button type="button" className={styles.say} aria-label={`Hear ${entry.term}`} onClick={() => onSpeak(entry.term)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6" />
          </svg>
        </button>
      </div>
      <div className={styles.vocabArabic} lang="ar" dir="rtl">
        {entry.arabic}
      </div>
      <div className={styles.vocabEnglish}>{entry.definition}</div>
    </div>
  );
}
