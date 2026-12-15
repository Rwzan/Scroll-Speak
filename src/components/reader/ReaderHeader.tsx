"use client";

import { ChevronLeftIcon, FlagIcon } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TEXT_SCALES, type TextScale } from "@/lib/teleprompter/timing";
import { cn } from "@/lib/utils";
import { stageButton } from "./ReaderControls";

type Props = {
  topicName: string;
  subtopicName?: string;
  aiGenerated: boolean;
  textScale: TextScale;
  onTextScale: (scale: TextScale) => void;
  /** Generated passages: open the report dialog (ADR-28). */
  onReport?: () => void;
};

export function ReaderHeader({ topicName, subtopicName, aiGenerated, textScale, onTextScale, onReport }: Props) {
  const i = TEXT_SCALES.indexOf(textScale);
  const smaller = TEXT_SCALES[i - 1];
  const larger = TEXT_SCALES[i + 1];

  return (
    <header className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
      <Link
        href="/"
        aria-label="Back to the library"
        className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-full pr-3 pl-1.5 font-heading max-sm:pr-1.5 text-[13px] font-semibold tracking-[0.08em] text-stage-mute hover:text-stage-ink"
      >
        <ChevronLeftIcon className="size-5" aria-hidden="true" />
        <span className="max-sm:hidden">LIBRARY</span>
      </Link>
      <span aria-hidden="true" className="h-6 w-px bg-stage-line" />
      <p className="min-w-0 truncate font-heading text-[15px] text-stage-mute">
        {/* Phones: just the subtopic (the most specific), so nothing is cut off mid-word. */}
        <em className={cn("text-burgundy not-italic dark:text-gold-soft", subtopicName && "max-sm:hidden")}>{topicName}</em>
        {subtopicName && (
          <>
            <span className="max-sm:hidden"> · </span>
            {subtopicName}
          </>
        )}
      </p>
      {aiGenerated && (
        <Badge variant="outline" className="shrink-0 border-gold text-gold">
          AI-generated<span className="max-sm:hidden"> · from readers</span>
        </Badge>
      )}

      <div className="ml-auto flex items-center gap-2">
        {aiGenerated && onReport && (
          <Button
            variant="ghost"
            aria-label="Report this passage"
            onClick={onReport}
            className={cn(stageButton, "size-11 rounded-full border bg-transparent text-stage-mute hover:text-stage-ink")}
          >
            <FlagIcon className="size-[18px]" />
          </Button>
        )}
        <div role="group" aria-label="Text size" className="flex overflow-hidden rounded-full border border-stage-line">
          <Button
            variant="ghost"
            aria-label="Smaller text"
            disabled={smaller === undefined}
            onClick={() => smaller && onTextScale(smaller)}
            className="h-11 w-11 rounded-none font-heading text-sm text-stage-mute hover:bg-stage-control hover:text-stage-ink"
          >
            <span aria-hidden="true">A−</span>
          </Button>
          <span aria-hidden="true" className="my-2.5 w-px bg-stage-line" />
          <Button
            variant="ghost"
            aria-label="Larger text"
            disabled={larger === undefined}
            onClick={() => larger && onTextScale(larger)}
            className="h-11 w-11 rounded-none font-heading text-lg text-stage-ink hover:bg-stage-control"
          >
            <span aria-hidden="true">A+</span>
          </Button>
        </div>
        <ThemeToggle className={cn(stageButton, "bg-transparent")} />
      </div>
    </header>
  );
}
