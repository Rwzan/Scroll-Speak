"use client";

import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useState, type CSSProperties } from "react";
import { getPassages, topicIconShapes, topics, type TopicId } from "@/content";
import { useHistory } from "@/lib/history";
import { READERS_SUBTOPIC, type Selection } from "@/lib/picker";
import { readPassageIds } from "@/lib/progress";
import { setSelection } from "@/lib/reading-session";
import { useSharedLibrary, type SharedSummary } from "@/lib/shared-library";
import { cn } from "@/lib/utils";

type Topic = (typeof topics)[number];

/** Newest reader passages shown before "Show all". */
const READERS_SHOWN = 3;

const wordsIn = (paragraphs: string[]) => paragraphs.join(" ").split(/\s+/).filter(Boolean).length;

/** A gentle shimmer on the title while its passage loads. */
function PendingTitle({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={cn("transition-opacity", pending && "animate-pulse opacity-60")}>{children}</span>;
}

type Entry = { id: string; title: string; words?: number; read: boolean };

/** One line of the contents: the title, a dotted leader, the length and a ✓ once read. */
function ContentsLine({ entry, selection }: { entry: Entry; selection: Selection }) {
  return (
    <li>
      <Link
        href={`/read/${entry.id}`}
        onClick={() => setSelection(selection)}
        className="group flex min-h-11 items-baseline gap-2 py-1.5 text-[17px] leading-snug"
      >
        <span className="min-w-0 font-sans text-foreground underline-offset-4 group-hover:text-primary group-hover:underline">
          <PendingTitle>{entry.title}</PendingTitle>
        </span>
        <span aria-hidden="true" className="min-w-6 flex-1 translate-y-[-0.3em] border-b border-dotted border-ornament-line" />
        {entry.words !== undefined && (
          <span className="shrink-0 font-sans text-sm text-muted-foreground tabular-nums">{entry.words} words</span>
        )}
        <span className="grid w-4 shrink-0 place-items-center self-center">
          {entry.read && <CheckIcon className="size-4 text-success" aria-hidden="true" />}
        </span>
        {entry.read && <span className="sr-only">, read</span>}
      </Link>
    </li>
  );
}

function Chapter({
  topic,
  shared,
  read,
  onNext,
}: {
  topic: Topic;
  shared: SharedSummary[];
  read: Set<string>;
  onNext: (selection: Selection) => void;
}) {
  const [open, setOpen] = useState(false);
  const [allReaders, setAllReaders] = useState(false);
  const curated = getPassages(topic.id);
  const ids = [...curated.map((p) => p.id), ...shared.map((p) => p.id)];
  const readCount = ids.filter((id) => read.has(id)).length;
  const status =
    readCount === 0
      ? `${ids.length} passages`
      : readCount === ids.length
        ? `All ${ids.length} read`
        : `${readCount} of ${ids.length} read`;
  const bodyId = `chapter-${topic.id}`;
  const subtopics = topic.subtopics.map((s) => s.name).join(" · ");

  const heading = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-(--c) text-leather-ink shadow-[0_0_0_2px_var(--page),0_0_0_3px_var(--gold)]">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
          {topicIconShapes[topic.id as TopicId]}
        </svg>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-sans text-[22px] leading-tight font-semibold text-foreground">{topic.name}</span>
        <span className="font-serif text-base text-muted-foreground italic lg:hidden">{subtopics}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 font-sans text-sm text-muted-foreground tabular-nums">
        {readCount === ids.length && <CheckIcon className="size-4 text-success" aria-hidden="true" />}
        {status}
      </span>
    </>
  );

  return (
    <section
      aria-label={topic.name}
      style={{ "--c": topic.color } as CSSProperties}
      className="break-inside-avoid border-b border-border pb-1 lg:mb-9 lg:border-b-0 lg:pb-0"
    >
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

      <div id={bodyId} className={cn("flex flex-col gap-4 pt-2 pb-4 pl-[58px] max-sm:pl-0 lg:pt-3", !open && "max-lg:hidden")}>
        {topic.subtopics.map((s) => {
          const passages = getPassages(topic.id, s.id);
          if (passages.length === 0) return null;
          return (
            <div key={s.id}>
              <h4 className="font-heading text-xs font-semibold tracking-[0.12em] text-primary uppercase">{s.name}</h4>
              <ol>
                {passages.map((p) => (
                  <ContentsLine
                    key={p.id}
                    entry={{ id: p.id, title: p.title, words: wordsIn(p.paragraphs), read: read.has(p.id) }}
                    selection={{ topicId: topic.id, subtopicId: s.id }}
                  />
                ))}
              </ol>
            </div>
          );
        })}

        {shared.length > 0 && (
          <div>
            <h4 className="font-heading text-xs font-semibold tracking-[0.12em] text-primary uppercase">
              From readers <span className="font-sans font-normal tracking-normal normal-case">· AI-generated</span>
            </h4>
            <ol>
              {(allReaders ? shared : shared.slice(0, READERS_SHOWN)).map((p) => (
                <ContentsLine
                  key={p.id}
                  entry={{ id: p.id, title: p.title, read: read.has(p.id) }}
                  selection={{ topicId: topic.id, subtopicId: READERS_SUBTOPIC }}
                />
              ))}
            </ol>
            {shared.length > READERS_SHOWN && (
              <button
                type="button"
                onClick={() => setAllReaders((v) => !v)}
                className="mt-1 min-h-11 font-sans text-[15px] text-primary underline underline-offset-4"
              >
                {allReaders ? "Show fewer" : `Show all ${shared.length} from readers`}
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => onNext({ topicId: topic.id, subtopicId: null })}
          className="group flex min-h-11 items-center gap-2 self-start font-sans text-[16px] font-semibold text-primary"
        >
          {readCount === ids.length ? `Read ${topic.name} again` : `Next unread in ${topic.name}`}
          <ArrowRightIcon className="size-4 text-gold transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

/**
 * The library as a book's contents page: each topic a chapter, its passages
 * listed by title under their subtopics, so a reader can choose (or re-read)
 * a particular passage. Desktop shows every chapter in two columns; smaller
 * screens fold each chapter open on demand.
 */
export function Contents({ onNext }: { onNext: (selection: Selection) => void }) {
  const read = readPassageIds(useHistory());
  const shared = useSharedLibrary();

  return (
    <div className="lg:columns-2 lg:gap-14">
      {topics.map((topic) => (
        <Chapter
          key={topic.id}
          topic={topic}
          shared={shared.filter((p) => p.topicId === topic.id)}
          read={read}
          onNext={onNext}
        />
      ))}
    </div>
  );
}
