import { Fragment, memo, type MouseEvent, type Ref } from "react";
import type { Token } from "@/lib/teleprompter/tokenize";
import styles from "./reader.module.css";

type Props = {
  title: string;
  /** Tokens grouped by paragraph. */
  paragraphs: Token[][];
  /** A word was clicked or tapped. Pass a stable callback (memo). */
  onWordTap?: (index: number) => void;
  ref: Ref<HTMLDivElement>;
};

/**
 * The text block that scrolls. Rendered once per passage; after that the
 * engine moves it and sets each word's data-state, and "Check me" sets
 * data-said, so this never re-renders while reading.
 */
export const Teleprompter = memo(function Teleprompter({ title, paragraphs, onWordTap, ref }: Props) {
  // One delegated handler instead of one per word.
  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    const word = (e.target as Element).closest<HTMLElement>("[data-i]");
    if (word && onWordTap) onWordTap(Number(word.dataset.i));
  };

  return (
    <div ref={ref} className={styles.text} onClick={handleClick}>
      <h1 className={styles.title}>{title}</h1>
      {paragraphs.map((tokens, p) => (
        <p key={p} className={styles.paragraph}>
          {tokens.map((token, i) => (
            <Fragment key={token.index}>
              {i > 0 && " "}
              <span data-i={token.index} className={styles.word}>
                {token.text}
              </span>
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
});
