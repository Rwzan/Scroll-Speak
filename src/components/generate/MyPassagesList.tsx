"use client";

import { CheckIcon, CopyPlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { getTopic } from "@/content";
import { forgetPassage, keepPassage, useHistory, useMyPassages } from "@/lib/history";
import type { SavedPassage } from "@/lib/my-passages";
import { readPassageIds } from "@/lib/progress";
import { cn } from "@/lib/utils";

const noSubscribe = () => () => {};
const useNow = () => useSyncExternalStore(noSubscribe, () => Math.floor(Date.now() / 60_000), () => 0);

/** "today", "yesterday", "3 days ago", or a date. */
function writtenAgo(iso: string, nowMinute: number): string {
  if (!nowMinute) return "";
  const days = Math.floor((nowMinute * 60_000 - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** "Write another like this": the same topic, angle and region, ready to change. */
function likeThis(p: SavedPassage): string {
  const q = new URLSearchParams({ topic: p.topicId });
  if (p.subject) q.set("subject", p.subject);
  return `/generate?${q}`;
}

/**
 * The passages this browser wrote, newest first: open again, write another
 * like it, or remove (with undo). They are also in the shared library.
 */
export function MyPassagesList() {
  const { passages } = useMyPassages();
  const read = readPassageIds(useHistory());
  const now = useNow();

  const remove = (p: SavedPassage) => {
    forgetPassage(p.id);
    toast(`Removed “${p.title}” from this list.`, {
      action: { label: "Undo", onClick: () => keepPassage(p) },
    });
  };

  return (
    <section aria-labelledby="mine-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="mine-title" className="font-heading text-2xl font-bold text-primary">
          Your passages
        </h2>
        <p className="font-serif text-[17px] text-muted-foreground italic">On this device, and in the library for everyone</p>
        <span aria-hidden="true" className="h-px min-w-12 flex-1 self-center bg-linear-to-r from-gold to-transparent" />
      </div>
      {passages.length === 0 ? (
        <p className="text-base text-pretty text-muted-foreground">
          Passages you write appear here, and in the library for every reader.
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3">
          {passages.map((p) => {
            const topic = getTopic(p.topicId);
            const done = read.has(p.id);
            const ago = writtenAgo(p.createdAt, now);
            return (
              <li key={p.id} className="flex items-center gap-1 rounded-lg border border-border bg-card p-3 pl-4">
                <Link href={`/read/${p.id}`} className="group flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="line-clamp-2 font-sans text-[17px] leading-snug font-semibold group-hover:text-primary">
                    {p.title}
                  </b>
                  <span className="block truncate font-serif text-[15px] text-muted-foreground italic">
                    {topic?.name}
                    {p.subject && ` · ${p.subject}`}
                  </span>
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    {ago && <span>Written {ago}</span>}
                    {done && (
                      <span className="flex items-center gap-1 font-semibold text-success">
                        <CheckIcon className="size-3.5" aria-hidden="true" /> Read
                      </span>
                    )}
                  </span>
                </Link>
                <Link
                  href={likeThis(p)}
                  aria-label={`Write another like “${p.title}”`}
                  title="Write another like this"
                  className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground")}
                >
                  <CopyPlusIcon className="size-[18px]" aria-hidden="true" />
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${p.title}`}
                  onClick={() => remove(p)}
                  className="size-11 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                >
                  <Trash2Icon className="size-[18px]" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
