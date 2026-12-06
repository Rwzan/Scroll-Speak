import { Fragment, memo, type Ref } from "react";
import type { Token } from "@/lib/teleprompter/tokenize";
import styles from "./reader.module.css";

type Props = {
  title: string;
  /** Tokens grouped by paragraph. */
  paragraphs: Token[][];
  ref: Ref<HTMLDivElement>;
};

/**
 * The text block that scrolls. Rendered once per passage; after that the
 * engine moves it and sets each word's data-state, so this never re-renders
 * while reading.
 */
export const Teleprompter = memo(function Teleprompter({ title, paragraphs, ref }: Props) {
  return (
    <div ref={ref} className={styles.text}>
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
