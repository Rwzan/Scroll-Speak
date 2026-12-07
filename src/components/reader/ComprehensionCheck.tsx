"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";
import type { ComprehensionQuestion } from "@/lib/schemas/passage";
import { cn } from "@/lib/utils";

type Props = {
  question: ComprehensionQuestion;
  /** Called once, with the first answer. */
  onAnswer: (correct: boolean) => void;
};

const LETTERS = ["A", "B", "C", "D"];

/**
 * One multiple-choice question on the end screen. The first answer counts:
 * after it the options lock, the right one is marked, and the explanation
 * (which points back to the passage) appears.
 */
export function ComprehensionCheck({ question, onAnswer }: Props) {
  const [chosen, setChosen] = useState<number | null>(null);
  const id = useId();
  const answered = chosen !== null;
  const correct = chosen === question.answerIndex;

  const choose = (i: number) => {
    if (answered) return;
    setChosen(i);
    onAnswer(i === question.answerIndex);
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-lg border border-stage-line bg-stage-control/60 p-5 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h3 id={`${id}-title`} className="font-heading text-xs font-semibold tracking-[0.14em] text-burgundy uppercase dark:text-gold-soft">
          Check your understanding
        </h3>
        <p id={`${id}-q`} className="font-serif text-[22px] leading-snug">
          {question.question}
        </p>
      </div>

      <div role="group" aria-labelledby={`${id}-q`} className="grid gap-2.5 sm:grid-cols-2">
        {question.options.map((option, i) => {
          const isAnswer = i === question.answerIndex;
          const isChosen = i === chosen;
          const state = !answered ? "open" : isAnswer ? "right" : isChosen ? "wrong" : "other";
          return (
            <button
              key={option}
              type="button"
              aria-pressed={isChosen}
              aria-disabled={answered && !isChosen ? true : undefined}
              onClick={() => choose(i)}
              data-state={state}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left text-[17px] leading-snug transition-colors",
                "border-stage-line bg-transparent hover:border-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                "data-[state=right]:border-success data-[state=right]:bg-success/15",
                "data-[state=wrong]:border-burgundy data-[state=wrong]:bg-burgundy/12",
                "data-[state=other]:opacity-60 data-[state=other]:hover:border-stage-line",
                answered && "cursor-default",
              )}
            >
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full border border-current/40 font-heading text-[13px] font-semibold"
              >
                {state === "right" ? <CheckIcon className="size-4" /> : state === "wrong" ? <XIcon className="size-4" /> : LETTERS[i]}
              </span>
              {option}
            </button>
          );
        })}
      </div>

      <div aria-live="polite">
        {answered && (
          <p className="text-[17px] leading-relaxed">
            <b className={cn("font-heading", correct ? "text-success" : "text-burgundy dark:text-gold-soft")}>
              {correct ? "Correct. " : "Not quite. "}
            </b>
            {!correct && <>The answer is “{question.options[question.answerIndex]}”. </>}
            <span className="text-stage-mute">{question.explanation}</span>
          </p>
        )}
      </div>
    </section>
  );
}
