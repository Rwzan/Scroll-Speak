"use client";

import { BookOpenIcon, Trash2Icon, Volume2Icon } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { SPEECH_MESSAGES } from "@/components/reader/messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import { deleteWord, lookUpPassage, useMyPassages, useWordList } from "@/lib/history";
import { dueWords, MAX_BOX, type SavedWord } from "@/lib/words";
import { ReviewSession } from "./ReviewSession";

const noSubscribe = () => () => {};
const useNowMinute = () => useSyncExternalStore(noSubscribe, () => Math.floor(Date.now() / 60_000), () => 0);

/** The personal word list and its review. */
export function MyWords() {
  const list = useWordList();
  const mine = useMyPassages();
  const minute = useNowMinute();
  const due = minute ? dueWords(list, new Date((minute + 1) * 60_000)) : [];
  const [session, setSession] = useState<SavedWord[] | null>(null);
  const { speak } = useSpeechSynthesis();
  const say = (term: string) => {
    if (!speak(term, { rate: 0.8 })) toast.error(SPEECH_MESSAGES.cannotSpeak);
  };

  if (session) return <ReviewSession queue={session} onSpeak={say} onDone={() => setSession(null)} />;

  const words = [...list.words].sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-serif text-lg text-muted-foreground italic">
          {words.length === 0
            ? "Nothing saved yet."
            : `${words.length} ${words.length === 1 ? "word" : "words"} · ${due.length} ready to review`}
        </p>
        <Button
          disabled={due.length === 0}
          onClick={() => setSession(due)}
          className="seal h-12 gap-2 rounded-full px-6 font-heading tracking-wide"
        >
          <BookOpenIcon className="size-4" /> {due.length > 0 ? `Review ${due.length}` : "All caught up"}
        </Button>
      </div>

      {words.length === 0 ? (
        <div className="page-frame rounded-lg border border-border bg-card p-8 text-center text-lg">
          Save words from the end of a passage (the bookmark on each card), or words that “Check me” didn’t catch.
          They will wait here for you to review.{" "}
          <Link href="/" className="text-primary underline underline-offset-4">
            Go to the library
          </Link>
          .
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
          {words.map((w) => {
            const from = lookUpPassage(w.passageId, mine);
            return (
              <li
                key={w.term}
                className="page-frame flex flex-col gap-1.5 rounded-xl border border-border bg-card p-4 transition-all duration-200 [--frame-bg:var(--card)] hover:-translate-y-0.5 hover:border-gold/70 hover:shadow-[0_10px_24px_-16px_color-mix(in_srgb,var(--gold)_45%,transparent)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <b lang="en" className="font-heading text-xl font-bold text-primary">
                    {w.term}
                  </b>
                  <div className="flex">
                    <Button variant="ghost" size="icon" aria-label={`Hear ${w.term}`} onClick={() => say(w.term)} className="size-10 rounded-full">
                      <Volume2Icon className="size-[18px]" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${w.term}`}
                      onClick={() => deleteWord(w.term)}
                      className="size-10 rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <Trash2Icon className="size-[18px]" />
                    </Button>
                  </div>
                </div>
                {w.arabic && (
                  <p lang="ar" dir="rtl" className="font-arabic text-xl">
                    {w.arabic}
                  </p>
                )}
                {w.definition && <p className="text-base text-muted-foreground">{w.definition}</p>}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground">
                  <Badge variant="outline">{w.source === "missed" ? "To practise" : "Vocabulary"}</Badge>
                  <span aria-label={`Familiarity ${w.box} of ${MAX_BOX}`} className="flex gap-0.5">
                    {Array.from({ length: MAX_BOX }, (_, i) => (
                      <span key={i} aria-hidden="true" className={`size-1.5 rounded-full ${i < w.box ? "bg-gold" : "bg-muted"}`} />
                    ))}
                  </span>
                  {from && (
                    <Link href={`/read/${from.id}`} className="truncate underline-offset-4 hover:underline">
                      from “{from.title}”
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
