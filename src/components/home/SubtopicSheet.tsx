"use client";

import { CheckIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPassages } from "@/content";
import { useHistory } from "@/lib/history";
import { READERS_SUBTOPIC, type Selection } from "@/lib/picker";
import { readPassageIds } from "@/lib/progress";
import { useSharedLibrary } from "@/lib/shared-library";
import type { Topic } from "./TopicGrid";

type Props = {
  topic: Topic | null;
  onClose: () => void;
  onChoose: (selection: Selection) => void;
};

/**
 * A topic's subtopics (shadcn Dialog): a bottom sheet on phones, a centred
 * panel from the `sm` breakpoint. Escape, backdrop click and × close it.
 */
export function SubtopicSheet({ topic, onClose, onChoose }: Props) {
  const read = readPassageIds(useHistory());
  const shared = useSharedLibrary().filter((p) => p.topicId === topic?.id);
  const tally = (ids: string[]) => ({ total: ids.length, read: ids.filter((id) => read.has(id)).length });
  const curatedIds = (subtopicId?: string) => (topic ? getPassages(topic.id, subtopicId).map((p) => p.id) : []);
  const sharedIds = shared.map((p) => p.id);

  const options = topic
    ? [
        {
          key: "all",
          label: `Anything in ${topic.name}`,
          selection: { topicId: topic.id, subtopicId: null },
          ...tally([...curatedIds(), ...sharedIds]),
        },
        ...topic.subtopics.map((s) => ({
          key: s.id,
          label: s.name,
          selection: { topicId: topic.id, subtopicId: s.id },
          ...tally(curatedIds(s.id)),
        })),
        // Passages other readers generated in this topic (ADR-28)
        ...(sharedIds.length > 0
          ? [
              {
                key: READERS_SUBTOPIC,
                label: "From readers (AI-generated)",
                selection: { topicId: topic.id, subtopicId: READERS_SUBTOPIC },
                ...tally(sharedIds),
              },
            ]
          : []),
      ]
    : [];

  return (
    <Dialog open={topic !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        style={topic ? ({ "--c": topic.color } as CSSProperties) : undefined}
        className="page-frame gap-5 bg-page p-6 [--frame-bg:var(--page)] max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-[560px]"
      >
        <DialogHeader>
          <DialogTitle className="font-heading text-[26px] leading-tight font-bold text-primary">{topic?.name}</DialogTitle>
          <DialogDescription className="font-serif text-base italic">
            Pick a subtopic; Next keeps you in it. Passages you have not read come first.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2.5">
          {options.map((o, i) => (
            <li key={o.key}>
              <button
                type="button"
                autoFocus={i === 0}
                onClick={() => onChoose(o.selection)}
                className="flex min-h-14 w-full items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3 text-left font-heading text-[17px] font-semibold hover:border-gold"
              >
                {o.label}
                <span className="flex items-center gap-1.5 font-serif text-base font-medium text-muted-foreground italic">
                  {o.read === o.total && o.total > 0 && <CheckIcon className="size-4 text-success" aria-hidden="true" />}
                  {o.read} of {o.total} read
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

