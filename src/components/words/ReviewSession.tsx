"use client";

import { CheckIcon, RotateCcwIcon, Volume2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { recordReview } from "@/lib/history";
import type { SavedWord } from "@/lib/words";

type Props = {
  /** The words to review, fixed when the session starts. */
  queue: SavedWord[];
  onSpeak: (term: string) => void;
  onDone: () => void;
};

/** Flashcards over the due words: see the word, hear it, reveal its meaning, say whether you knew it. */
export function ReviewSession({ queue, onSpeak, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [known, setKnown] = useState(0);
  const word = queue[index];

  const answer = (knew: boolean) => {
    recordReview(word.term, knew);
    if (knew) setKnown((n) => n + 1);
    setRevealed(false);
    setIndex((i) => i + 1);
  };

  if (!word) {
    return (
      <section aria-labelledby="review-done" className="page-frame flex flex-col items-center gap-4 rounded-lg bg-paper p-8 text-center text-paper-ink [--frame-bg:var(--paper)]">
        <h2 id="review-done" className="font-heading text-2xl font-bold text-paper-accent">
          Review done
        </h2>
        <p className="text-lg">
          You knew {known} of {queue.length}. Words you knew come back later; the others are ready to review again now.
        </p>
        <Button onClick={onDone} className="seal h-11 rounded-full px-6 font-heading tracking-wide">
          Back to my words
        </Button>
      </section>
    );
  }

  return (
    <section aria-label="Review" className="flex flex-col items-center gap-5">
      <p className="font-heading text-sm tracking-[0.12em] text-muted-foreground" aria-live="polite">
        CARD {index + 1} OF {queue.length}
      </p>
      <div className="page-frame flex min-h-64 w-full max-w-xl flex-col items-center justify-center gap-4 rounded-lg bg-paper p-8 text-center text-paper-ink [--frame-bg:var(--paper)]">
        <div className="flex items-center gap-3">
          <b lang="en" className="font-heading text-4xl font-bold text-paper-accent">
            {word.term}
          </b>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Hear ${word.term}`}
            onClick={() => onSpeak(word.term)}
            className="size-11 rounded-full border border-paper-accent/40 text-paper-accent hover:bg-paper-accent/10 hover:text-paper-accent"
          >
            <Volume2Icon className="size-5" />
          </Button>
        </div>
        {revealed ? (
          <div className="flex flex-col gap-1" aria-live="polite">
            {word.arabic && (
              <p lang="ar" dir="rtl" className="font-arabic text-3xl">
                {word.arabic}
              </p>
            )}
            {word.definition && <p className="text-xl text-paper-mute">{word.definition}</p>}
            {!word.arabic && !word.definition && (
              <p className="text-lg text-paper-mute">Saved while practising. Say it aloud, then check with the speaker.</p>
            )}
          </div>
        ) : (
          <Button
            variant="outline"
            onClick={() => setRevealed(true)}
            className="h-11 rounded-full border-paper-accent/40 bg-transparent px-6 font-heading text-paper-ink hover:bg-paper-accent/10 hover:text-paper-ink"
          >
            Show the meaning
          </Button>
        )}
      </div>
      <div className="flex gap-3">
        <Button
          variant="outline"
          disabled={!revealed}
          onClick={() => answer(false)}
          className="h-12 gap-2 rounded-full bg-transparent px-6 font-heading tracking-wide"
        >
          <RotateCcwIcon className="size-4" /> Not yet
        </Button>
        <Button
          disabled={!revealed}
          onClick={() => answer(true)}
          className="seal h-12 gap-2 rounded-full px-6 font-heading tracking-wide"
        >
          <CheckIcon className="size-4" /> Knew it
        </Button>
      </div>
      <Button variant="ghost" onClick={onDone} className="gap-2 text-muted-foreground">
        <XIcon className="size-4" /> End review
      </Button>
    </section>
  );
}
