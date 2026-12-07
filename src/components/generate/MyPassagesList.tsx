"use client";

import { CheckIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getTopic } from "@/content";
import { forgetPassage, useHistory, useMyPassages } from "@/lib/history";
import { readPassageIds } from "@/lib/progress";

/** The passages this browser wrote, newest first: open again, or remove. */
export function MyPassagesList() {
  const { passages } = useMyPassages();
  const read = readPassageIds(useHistory());
  if (passages.length === 0) return null;

  return (
    <section aria-labelledby="mine-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="mine-title" className="font-heading text-2xl font-bold text-primary">
          Your passages
        </h2>
        <p className="font-serif text-[17px] text-muted-foreground italic">Kept in this browser</p>
        <span aria-hidden="true" className="h-px min-w-12 flex-1 self-center bg-linear-to-r from-gold to-transparent" />
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
        {passages.map((p) => {
          const topic = getTopic(p.topicId);
          const done = read.has(p.id);
          return (
            <li key={p.id} className="flex items-center gap-2 rounded-lg border border-border bg-card p-3 pl-4">
              <Link href={`/read/${p.id}`} className="group flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate font-heading text-[17px] font-semibold group-hover:text-primary">{p.title}</b>
                <span className="flex items-center gap-1.5 truncate font-serif text-[15px] text-muted-foreground italic">
                  {topic?.name}
                  {p.subject && ` · ${p.subject}`}
                  {done && (
                    <>
                      <CheckIcon className="size-3.5 shrink-0 text-success not-italic" aria-hidden="true" />
                      <span className="sr-only">, read</span>
                    </>
                  )}
                </span>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${p.title}`}
                onClick={() => forgetPassage(p.id)}
                className="size-10 shrink-0 rounded-full text-muted-foreground"
              >
                <Trash2Icon className="size-[18px]" />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
