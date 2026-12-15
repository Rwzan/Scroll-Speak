"use client";

import { ArrowRightIcon, BookmarkCheckIcon, BookmarkPlusIcon, FeatherIcon, LibraryIcon, RotateCcwIcon, Volume2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { SaveNudge } from "@/components/account/SaveNudge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { ComprehensionQuestion, VocabEntry } from "@/lib/schemas/passage";
import { cn } from "@/lib/utils";
import { ComprehensionCheck } from "./ComprehensionCheck";
import { VocabularyCard } from "./VocabularyCard";

type Props = {
  vocabulary: VocabEntry[];
  question?: ComprehensionQuestion;
  onAnswer: (correct: boolean) => void;
  /** Generated passages: "Write another" (to /generate for this topic) and the AI note. */
  writeAnotherHref?: string;
  /** "Check me" was used during this reading. */
  checked: boolean;
  saidCount: number;
  wordCount: number;
  /** Words "Check me" did not hear (see lib/speech/missedWords). */
  missed: string[];
  isSaved: (term: string) => boolean;
  onSpeak: (term: string) => void;
  onToggleVocab: (entry: VocabEntry) => void;
  onToggleMissed: (term: string) => void;
  onNext: () => void;
  onAgain: () => void;
  onBack: () => void;
};

const NUMBER_WORDS: Record<number, string> = { 3: "three", 4: "four", 5: "five" };

export function endMessage(checked: boolean, saidCount: number, wordCount: number, vocabCount: number): string {
  const n = NUMBER_WORDS[vocabCount] ?? String(vocabCount);
  return checked
    ? `Check me heard ${saidCount} of ${wordCount} words. Missed words are only a hint: browsers miss some words even when you say them right.`
    : `Answer the question, then meet ${n} useful words from the passage: hear them, or save them to review later.`;
}

const endButton = "h-12 rounded-full px-6 font-heading text-[15px] tracking-wide";
const quietButton = "gap-2 border-stage-line bg-transparent text-stage-ink hover:border-gold hover:bg-transparent hover:text-stage-ink";

/** "Well read": after the last line. The question, the vocabulary, words to practise. */
export function EndScreen(props: Props) {
  const { vocabulary, question, checked, saidCount, wordCount, missed, isSaved, writeAnotherHref } = props;
  const titleId = useId(); // unique: Next.js can keep several reader pages in the DOM (hidden)
  const percent = wordCount ? Math.round((saidCount / wordCount) * 100) : 0;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** What the last save button did, for screen readers. */
  const [saveNote, setSaveNote] = useState("");

  // Arrive at the top, on "Well read": the result and the question come before the ways out.
  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const toggleVocab = (entry: VocabEntry) => {
    setSaveNote(isSaved(entry.term) ? `Removed ${entry.term} from My words.` : `Saved ${entry.term} to My words.`);
    props.onToggleVocab(entry);
  };
  const toggleMissed = (term: string) => {
    setSaveNote(isSaved(term) ? `Removed ${term} from My words.` : `Saved ${term} to My words.`);
    props.onToggleMissed(term);
  };

  return (
    <div
      ref={scrollerRef}
      role="region"
      aria-labelledby={titleId}
      className="absolute inset-0 z-20 overflow-auto bg-[radial-gradient(120%_80%_at_50%_30%,var(--stage),var(--stage-deep)_70%)] text-stage-ink"
    >
      <p className="sr-only" aria-live="polite">
        {saveNote}
      </p>
      <div className="mx-auto flex max-w-[860px] flex-col gap-7 px-[calc(var(--side)+1rem)] py-[clamp(24px,5vw,52px)]">
        <header className="text-center">
          <h2
            id={titleId}
            ref={headingRef}
            tabIndex={-1}
            className="outline-none font-heading text-[clamp(28px,4.4vw,40px)] leading-tight font-bold text-burgundy dark:text-gold-soft"
          >
            Well read
          </h2>
          {checked && (
            <div className="mx-auto mt-4 flex max-w-xs items-center gap-3" aria-hidden="true">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-stage-line/60">
                <div className="h-full rounded-full bg-linear-to-r from-burgundy to-gold" style={{ width: `${percent}%` }} />
              </div>
              <span className="font-heading text-sm text-stage-mute tabular-nums">{percent}%</span>
            </div>
          )}
          <p className="mx-auto mt-3 max-w-[60ch] font-sans text-lg text-pretty text-stage-mute">
            {endMessage(checked, saidCount, wordCount, vocabulary.length)}
          </p>
        </header>

        {question && <ComprehensionCheck question={question} onAnswer={props.onAnswer} />}

        <section aria-labelledby={`${titleId}-words`} className="flex flex-col gap-3">
          <h3 id={`${titleId}-words`} className="font-heading text-lg font-semibold">
            Words from the passage
          </h3>
          <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">
            {vocabulary.map((entry) => (
              <VocabularyCard
                key={entry.term}
                entry={entry}
                saved={isSaved(entry.term)}
                onSpeak={props.onSpeak}
                onToggleSave={toggleVocab}
              />
            ))}
          </div>
        </section>

        {checked && missed.length > 0 && (
          <section aria-labelledby={`${titleId}-missed`} className="flex flex-col gap-3">
            <h3 id={`${titleId}-missed`} className="font-heading text-lg font-semibold">
              Words to practise
            </h3>
            <p className="-mt-2 text-base text-pretty text-stage-mute">
              “Check me” didn’t catch these. Hear them, then save the tricky ones to review.
            </p>
            <ul className="flex flex-wrap gap-2">
              {missed.map((term) => {
                const saved = isSaved(term);
                return (
                  <li
                    key={term}
                    className="flex items-center gap-1 rounded-full border border-stage-line bg-stage-control py-1 pr-1 pl-4"
                  >
                    <span className="mr-1 text-lg">{term}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hear ${term}`}
                      onClick={() => props.onSpeak(term)}
                      className="size-9 rounded-full text-stage-mute hover:bg-stage-line/40 hover:text-stage-ink"
                    >
                      <Volume2Icon className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-pressed={saved}
                      aria-label={saved ? `Remove ${term} from my words` : `Save ${term} to my words`}
                      onClick={() => toggleMissed(term)}
                      className="size-9 rounded-full text-stage-mute hover:bg-stage-line/40 hover:text-stage-ink aria-pressed:text-gold-soft"
                    >
                      {saved ? <BookmarkCheckIcon className="size-4" /> : <BookmarkPlusIcon className="size-4" />}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            onClick={props.onNext}
            className={cn(endButton, "seal gap-2 bg-primary text-primary-foreground hover:bg-primary hover:brightness-110")}
          >
            New passage <ArrowRightIcon className="size-4" />
          </Button>
          <Button variant="outline" onClick={props.onAgain} className={cn(endButton, quietButton)}>
            <RotateCcwIcon className="size-4" /> Read it again
          </Button>
          {writeAnotherHref && (
            <Link href={writeAnotherHref} className={cn(buttonVariants({ variant: "outline" }), endButton, quietButton)}>
              <FeatherIcon className="size-4" /> Write another
            </Link>
          )}
          <Button variant="outline" onClick={props.onBack} className={cn(endButton, quietButton)}>
            <LibraryIcon className="size-4" /> Back to the library
          </Button>
        </div>
        <SaveNudge />
        <p className="text-center text-base text-pretty text-stage-mute">
          Saved words go to{" "}
          <Link href="/words" className="text-burgundy underline-offset-4 hover:underline dark:text-gold-soft">
            My words
          </Link>
          , where you can review them.
        </p>
        {writeAnotherHref && (
          <p className="-mt-4 text-center text-sm text-stage-mute">
            This passage is AI-generated: facts and translations can be wrong.
          </p>
        )}
      </div>
    </div>
  );
}
