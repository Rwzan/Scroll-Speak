import { Fragment, memo, type MouseEvent, type Ref } from "react";
import type { Token } from "@/lib/teleprompter/tokenize";

type Props = {
  title: string;
  /** Tokens grouped by paragraph. */
  paragraphs: Token[][];
  /** Words recognised by "Check me" (underlined). */
  saidIndices: ReadonlySet<number>;
  /** The word the voice is speaking during Listen, or -1. */
  spokenIndex: number;
  /** "Check me" is on for this reading: words the line has passed without being heard turn red. */
  markMissed?: boolean;
  /** "Check me" judges from this word on: words before it were read before it was switched on. */
  markFrom?: number;
  /** A word was clicked or tapped. Pass a stable callback (memo). */
  onWordTap?: (index: number) => void;
  ref: Ref<HTMLDivElement>;
};

/**
 * The text block that scrolls (ARCHITECTURE.md §3.3). It re-renders only when
 * the passage, the said words or the spoken word change; the engine moves it
 * and sets each word's data-state (ahead / now / done) without React.
 * Size follows the --reader-scale variable (text size control).
 */
export const Teleprompter = memo(function Teleprompter({
  title,
  paragraphs,
  saidIndices,
  spokenIndex,
  markMissed = false,
  markFrom = 0,
  onWordTap,
  ref,
}: Props) {
  // One delegated handler instead of one per word.
  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    const word = (e.target as Element).closest<HTMLElement>("[data-i]");
    if (word && onWordTap) onWordTap(Number(word.dataset.i));
  };

  return (
    <div
      ref={ref}
      onClick={handleClick}
      data-marking={markMissed ? "" : undefined}
      className="absolute inset-x-0 mx-auto w-[min(880px,calc(100%-3.5rem))] sm:w-[min(880px,calc(100%-4rem))] font-sans text-[calc(clamp(24px,4.2vw,42px)*var(--reader-scale,1))] leading-[1.55] font-medium will-change-transform"
    >
      <h1 className="mb-[0.5em] font-heading text-[0.58em] leading-tight font-semibold tracking-wide text-burgundy dark:text-gold-soft">
        {title}
      </h1>
      {paragraphs.map((tokens, p) => (
        <p key={p} className="m-0 [&+&]:mt-[0.5em]">
          {tokens.map((token, i) => (
            <Fragment key={token.index}>
              {i > 0 && " "}
              <span
                data-i={token.index}
                data-said={saidIndices.has(token.index) ? "" : undefined}
                data-spoken={spokenIndex === token.index ? "" : undefined}
                data-unjudged={markMissed && token.index < markFrom ? "" : undefined}
                className="cursor-pointer rounded-md text-word-ahead transition-colors duration-300 data-said:underline data-said:decoration-gold data-said:decoration-2 data-said:underline-offset-[0.2em] data-spoken:bg-gold/25 data-spoken:text-word-now data-spoken:shadow-[inset_0_-2px_0_var(--gold-soft)] data-[state=done]:text-word-done data-[state=now]:text-word-now [[data-marking]_&[data-state=done]:not([data-said]):not([data-unjudged])]:text-word-missed dark:data-[state=now]:[text-shadow:0_0_18px_rgb(224_184_102/0.35)]"
              >
                {token.text}
              </span>
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
});
