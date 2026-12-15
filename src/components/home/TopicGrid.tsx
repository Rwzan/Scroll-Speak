"use client";

import type { CSSProperties } from "react";
import { library, topicIconShapes, topics, type TopicId } from "@/content";
import { useHistory } from "@/lib/history";
import { topicProgress } from "@/lib/progress";
import { useSharedLibrary } from "@/lib/shared-library";

export type Topic = (typeof topics)[number];

/** The eight topics as medallion cards, each with how much of it has been read. */
export function TopicGrid({ onOpen }: { onOpen: (topic: Topic) => void }) {
  const history = useHistory();
  const shared = useSharedLibrary();

  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-4">
      {topics.map((topic) => {
        const { read, total } = topicProgress(library, history, topic.id);
        const status = read === 0 ? "Not started" : read === total ? `All ${total} read` : `${read} of ${total} read`;
        const fromReaders = shared.filter((p) => p.topicId === topic.id).length;
        return (
          <li key={topic.id}>
            <button
              type="button"
              onClick={() => onOpen(topic)}
              style={{ "--c": topic.color } as CSSProperties}
              className="page-frame group flex w-full items-center gap-4 rounded-lg border border-border bg-card p-4 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_5px_var(--card),inset_0_0_0_6px_var(--gold),0_14px_30px_-18px_rgb(60_30_10/0.6)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-(--c) text-leather-ink shadow-[0_0_0_3px_var(--card),0_0_0_4px_var(--gold)]">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-6 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]"
                >
                  {topicIconShapes[topic.id as TopicId]}
                </svg>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <b className="font-heading text-lg leading-tight font-semibold">
                  {topic.name}
                </b>
                <span className="truncate font-serif text-[15px] text-muted-foreground italic">
                  {topic.subtopics.map((s) => s.name).join(" · ")}
                  {fromReaders > 0 && <span className="text-gold not-italic"> · +{fromReaders} from readers</span>}
                </span>
                <span className="flex items-center gap-2" aria-hidden="true">
                  <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-border">
                    <span className="block h-full rounded-full bg-(--c)" style={{ width: `${(read / total) * 100}%` }} />
                  </span>
                  <span className="text-[13px] text-muted-foreground tabular-nums">
                    {read}/{total}
                  </span>
                </span>
              </span>
              {/* The name is the visible text plus this, so it matches what sighted users see. */}
              <span className="sr-only">{status}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
