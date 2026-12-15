"use client";

import { BookmarkCheckIcon, BookmarkPlusIcon, Volume2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { VocabEntry } from "@/lib/schemas/passage";

type Props = {
  entry: VocabEntry;
  saved: boolean;
  onSpeak: (term: string) => void;
  onToggleSave: (entry: VocabEntry) => void;
};

/** One word from the passage: term, Arabic, meaning, a speaker and a save button. */
export function VocabularyCard({ entry, saved, onSpeak, onToggleSave }: Props) {
  return (
    <div className="page-frame flex flex-col gap-1 rounded-md bg-paper p-[18px] text-paper-ink [--frame-bg:var(--paper)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b lang="en" className="min-w-0 font-heading text-[21px] leading-tight font-bold break-words text-paper-accent">
          {entry.term}
        </b>
        <div className="ml-auto flex shrink-0 gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Hear ${entry.term}`}
            onClick={() => onSpeak(entry.term)}
            className="size-11 rounded-full border border-paper-accent/40 text-paper-accent hover:bg-paper-accent/10 hover:text-paper-accent"
          >
            <Volume2Icon className="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={saved}
            aria-label={saved ? `Remove ${entry.term} from my words` : `Save ${entry.term} to my words`}
            onClick={() => onToggleSave(entry)}
            className="size-11 rounded-full border border-paper-accent/40 text-paper-accent hover:bg-paper-accent/10 hover:text-paper-accent aria-pressed:bg-paper-accent aria-pressed:text-paper"
          >
            {saved ? <BookmarkCheckIcon className="size-5" /> : <BookmarkPlusIcon className="size-5" />}
          </Button>
        </div>
      </div>
      <div lang="ar" dir="rtl" className="font-arabic text-[21px] leading-normal">
        {entry.arabic}
      </div>
      <div className="text-[17px] text-paper-mute">{entry.definition}</div>
      {saved && (
        <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-paper-accent">
          <BookmarkCheckIcon className="size-4" aria-hidden="true" /> Saved to My words
        </p>
      )}
    </div>
  );
}
