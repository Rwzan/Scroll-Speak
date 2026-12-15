"use client";

import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { getPassages, topicIconShapes, topics, type TopicId } from "@/content";
import { useHistory } from "@/lib/history";
import { READERS_SUBTOPIC, type Selection } from "@/lib/picker";
import { readPassageIds } from "@/lib/progress";
import { useSharedLibrary, type SharedSummary } from "@/lib/shared-library";
import { cn } from "@/lib/utils";

type Topic = (typeof topics)[number];

/** "4 passages" until one is read, then "1 of 4 read", then "All 4 read". */
function tally(ids: string[], read: Set<string>) {
  const done = ids.filter((id) => read.has(id)).length;
  const label = done === 0 ? `${ids.length} ${ids.length === 1 ? "passage" : "passages"}` : done === ids.length ? `All ${ids.length} read` : `${done} of ${ids.length} read`;
  return { done, total: ids.length, label };
}

/**
 * One line of the contents: a subtopic, a dotted leader, how much of it is
 * read. It opens the next unread passage there, and Next stays in it.
 */
function ContentsLine({ label, note, count, onOpen }: { label: string; note?: string; count: ReturnType<typeof tally>; onOpen: () => void }) {
  const complete = count.total > 0 && count.done === count.total;
  return (
    <li>
      <button type="button" onClick={onOpen} className="group flex min-h-11 w-full items-baseline gap-2 py-1.5 text-left text-[18px] leading-snug">
        <span className="min-w-0 font-sans text-foreground underline-offset-4 group-hover:text-primary group-hover:underline">
          {label}
          {note && <span className="font-serif text-base text-muted-foreground italic"> · {note}</span>}
        </span>
        <span aria-hidden="true" className="min-w-6 flex-1 translate-y-[-0.3em] border-b border-dotted border-ornament-line" />
        <span className="shrink-0 font-sans text-sm text-muted-foreground tabular-nums">{count.label}</span>
        <span className="grid w-4 shrink-0 place-items-center self-center" aria-hidden="true">
          {complete && <CheckIcon className="size-4 text-success" />}
        </span>
      </button>
    </li>
  );
}

function Chapter({
  topic,
  shared,
  read,
  onOpen,
}: {
  topic: Topic;
  shared: SharedSummary[];
  read: Set<string>;
  onOpen: (selection: Selection) => void;
}) {
  const [open, setOpen] = useState(false);
  const sharedIds = shared.map((p) => p.id);
  const all = tally([...getPassages(topic.id).map((p) => p.id), ...sharedIds], read);
  const bodyId = `chapter-${topic.id}`;

  const heading = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-(--c) text-leather-ink shadow-[0_0_0_2px_var(--page),0_0_0_3px_var(--gold)]">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
          {topicIconShapes[topic.id as TopicId]}
        </svg>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-sans text-[22px] leading-tight font-semibold text-foreground">{topic.name}</span>
        <span className="font-serif text-base text-muted-foreground italic lg:hidden">{topic.subtopics.map((s) => s.name).join(" · ")}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 font-sans text-sm text-muted-foreground tabular-nums">
        {all.done === all.total && all.total > 0 && <CheckIcon className="size-4 text-success" aria-hidden="true" />}
        {all.label}
      </span>
    </>
  );

  return (
    <section aria-label={topic.name} style={{ "--c": topic.color } as CSSProperties} className="break-inside-avoid border-b border-border pb-1 lg:mb-9 lg:border-b-0 lg:pb-0">
      <h3 className="font-normal">
        {/* Phones and tablets: a fold-open chapter. Desktop: always open, a plain heading. */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-16 w-full items-center gap-3.5 py-3 text-left lg:hidden"
        >
          {heading}
          <ChevronDownIcon className={cn("size-5 shrink-0 text-gold transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
        </button>
        <span className="flex items-center gap-3.5 border-b border-ornament-line pb-2.5 max-lg:hidden">{heading}</span>
      </h3>

      <div id={bodyId} className={cn("flex flex-col gap-2 pt-1 pb-4 pl-[58px] max-sm:pl-0 lg:pt-2", !open && "max-lg:hidden")}>
        <ol>
          {topic.subtopics.map((s) => {
            const ids = getPassages(topic.id, s.id).map((p) => p.id);
            if (ids.length === 0) return null;
            return (
              <ContentsLine key={s.id} label={s.name} count={tally(ids, read)} onOpen={() => onOpen({ topicId: topic.id, subtopicId: s.id })} />
            );
          })}
          {sharedIds.length > 0 && (
            <ContentsLine
              label="From readers"
              note="AI-generated"
              count={tally(sharedIds, read)}
              onOpen={() => onOpen({ topicId: topic.id, subtopicId: READERS_SUBTOPIC })}
            />
          )}
        </ol>
        <button
          type="button"
          onClick={() => onOpen({ topicId: topic.id, subtopicId: null })}
          className="group flex min-h-11 items-center gap-2 self-start font-sans text-[16px] font-semibold text-primary"
        >
          {all.done === all.total ? `Read ${topic.name} again` : `Next unread in ${topic.name}`}
          <ArrowRightIcon className="size-4 text-gold transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

/**
 * The library as a book's contents page: each topic a chapter, its
 * subtopics as the lines. A line opens the next unread passage in it (and
 * Next stays there), so the page stays the same size however many passages
 * a topic holds. Desktop shows every chapter in two columns; smaller screens
 * fold each chapter open on demand.
 */
export function Contents({ onOpen }: { onOpen: (selection: Selection) => void }) {
  const read = readPassageIds(useHistory());
  const shared = useSharedLibrary();

  return (
    <div className="lg:columns-2 lg:gap-14">
      {topics.map((topic) => (
        <Chapter key={topic.id} topic={topic} shared={shared.filter((p) => p.topicId === topic.id)} read={read} onOpen={onOpen} />
      ))}
    </div>
  );
}
