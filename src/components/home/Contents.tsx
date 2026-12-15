"use client";

import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { CHAPTER_ART, getPassages, topicIconShapes, topics, type TopicId } from "@/content";
import { useHistory } from "@/lib/history";
import { READERS_SUBTOPIC, type Selection } from "@/lib/picker";
import { readPassageIds } from "@/lib/progress";
import { useSharedLibrary, type SharedSummary } from "@/lib/shared-library";
import { cn } from "@/lib/utils";

type Topic = (typeof topics)[number];

/** "4 passages" until one is read, then "1 of 4 read", then "All 4 read". */
function tally(ids: string[], read: Set<string>) {
  const done = ids.filter((id) => read.has(id)).length;
  const label =
    done === 0
      ? `${ids.length} ${ids.length === 1 ? "passage" : "passages"}`
      : done === ids.length
        ? `All ${ids.length} read`
        : `${done} of ${ids.length} read`;
  return { done, total: ids.length, label };
}

/**
 * One line of the contents: a subtopic, a dotted leader, how much of it is
 * read. It opens the next unread passage there, and Next stays in it.
 */
function ContentsLine({
  label,
  note,
  count,
  onOpen,
}: {
  label: string;
  note?: string;
  count: ReturnType<typeof tally>;
  onOpen: () => void;
}) {
  const complete = count.total > 0 && count.done === count.total;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-[18px] leading-snug transition-colors hover:bg-gold/8 active:scale-[0.995]"
      >
        <span className="min-w-0 font-sans text-foreground underline-offset-4 transition-colors group-hover:text-primary group-hover:underline">
          {label}
          {note && <span className="font-serif text-base text-muted-foreground italic"> · {note}</span>}
        </span>
        <span aria-hidden="true" className="min-w-6 flex-1 translate-y-[-0.3em] border-b border-dotted border-ornament-line/80 transition-colors group-hover:border-gold/60" />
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
  index,
  shared,
  read,
  onOpen,
}: {
  topic: Topic;
  index: number;
  shared: SharedSummary[];
  read: Set<string>;
  onOpen: (selection: Selection) => void;
}) {
  const [open, setOpen] = useState(false);
  const sharedIds = shared.map((p) => p.id);
  const all = tally([...getPassages(topic.id).map((p) => p.id), ...sharedIds], read);
  const bodyId = `chapter-${topic.id}`;
  const art = CHAPTER_ART[topic.id as TopicId];

  const heading = (
    <>
      <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-(--c) text-leather-ink ring-2 ring-gold/45 ring-offset-2 ring-offset-card shadow-[0_4px_14px_-4px_color-mix(in_srgb,var(--c)_65%,transparent)] transition-transform duration-300 group-hover/card:scale-105">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
          {topicIconShapes[topic.id as TopicId]}
        </svg>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-sans text-[22px] leading-tight font-semibold text-foreground transition-colors group-hover/card:text-primary">
          {topic.name}
        </span>
        <span className="font-serif text-base text-muted-foreground italic lg:hidden">
          {topic.subtopics.map((s) => s.name).join(" · ")}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 font-sans text-sm text-muted-foreground tabular-nums">
        {all.done === all.total && all.total > 0 && <CheckIcon className="size-4 text-success" aria-hidden="true" />}
        {all.label}
      </span>
    </>
  );

  return (
    <motion.section
      aria-label={topic.name}
      style={{ "--c": topic.color } as CSSProperties}
      initial={{ opacity: 0.94, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.34, delay: index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="group/card relative flex flex-col overflow-hidden rounded-xl border border-border/90 bg-card/95 shadow-[0_2px_14px_-8px_rgb(0_0_0/0.12)] transition-[border-color,box-shadow] duration-300 hover:border-gold/75 hover:shadow-[0_16px_36px_-20px_color-mix(in_srgb,var(--c)_50%,transparent),0_0_0_1px_color-mix(in_srgb,var(--gold)_30%,transparent)] max-lg:px-4 max-lg:py-1 lg:p-6 dark:shadow-[0_14px_34px_-22px_rgb(0_0_0/0.8)]"
    >
      {/* Subtle chapter color wash & inner bookplate hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(95%_85%_at_0%_0%,color-mix(in_srgb,var(--c)_9%,transparent),transparent_65%)] transition-opacity duration-300 dark:bg-[radial-gradient(95%_85%_at_0%_0%,color-mix(in_srgb,var(--c)_24%,transparent),transparent_68%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[5px] rounded-[9px] border border-gold/15 transition-colors duration-300 group-hover/card:border-gold/35 max-lg:hidden"
      />

      {/* Subtle feathered bookplate illustration in the trailing corner */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-4 -bottom-4 select-none transition-all duration-500 ease-out group-hover/card:scale-105",
          open ? "h-44 w-44 opacity-[0.22]" : "h-28 w-28 opacity-[0.15]",
          "lg:h-48 lg:w-48 lg:opacity-[0.22] lg:group-hover/card:opacity-[0.33] dark:lg:opacity-[0.26] dark:lg:group-hover/card:opacity-[0.38]",
        )}
      >
        <Image
          src={art.src}
          alt=""
          fill
          sizes="(max-width: 1024px) 180px, 210px"
          style={{ objectPosition: art.position ?? "center center" }}
          className={cn(
            "artwork-paper artwork-vignette object-contain",
            topic.id === "space" && "dark:opacity-75 dark:contrast-125",
          )}
        />
      </div>

      <h3 className="relative z-10 font-normal">
        {/* Phones and tablets: a fold-open chapter. Desktop: always open, a plain heading. */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-16 w-full items-center gap-3.5 py-2.5 text-left lg:hidden"
        >
          {heading}
          <ChevronDownIcon className={cn("size-5 shrink-0 text-gold transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
        </button>
        <span className="flex items-center gap-3.5 border-b border-ornament-line/80 pb-3.5 max-lg:hidden">{heading}</span>
      </h3>

      <div id={bodyId} className={cn("relative z-10 flex flex-1 flex-col gap-2.5 pt-2 pb-3 pl-[58px] max-sm:pl-0 lg:pt-3.5 lg:pb-0", !open && "max-lg:hidden")}>
        <ol className="flex flex-col gap-0.5">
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
          className="group/cta mt-auto flex min-h-11 items-center gap-2 self-start pt-1 font-sans text-[16px] font-semibold text-primary transition-colors hover:text-foreground"
        >
          {all.done === all.total ? `Read ${topic.name} again` : `Next unread in ${topic.name}`}
          <ArrowRightIcon className="size-4 text-gold transition-transform duration-200 group-hover/cta:translate-x-1" aria-hidden="true" />
        </button>
      </div>
    </motion.section>
  );
}

/**
 * The library as a book's contents page: each topic a chapter, its
 * subtopics as the lines. A line opens the next unread passage in it (and
 * Next stays there), so the page stays the same size however many passages
 * a topic holds. Desktop shows every chapter in a two-column editorial grid;
 * smaller screens fold each chapter open on demand.
 */
export function Contents({ onOpen }: { onOpen: (selection: Selection) => void }) {
  const read = readPassageIds(useHistory());
  const shared = useSharedLibrary();

  return (
    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 lg:gap-6">
      {topics.map((topic, index) => (
        <Chapter
          key={topic.id}
          topic={topic}
          index={index}
          shared={shared.filter((p) => p.topicId === topic.id)}
          read={read}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
