"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { library, topics } from "@/content";
import { useHistory } from "@/lib/history";
import type { Selection } from "@/lib/picker";
import { readPassageIds } from "@/lib/progress";
import { choosePassage } from "@/lib/reading-session";
import { useSharedLibrary } from "@/lib/shared-library";
import { ContinueCard } from "./ContinueCard";
import { SubtopicSheet } from "./SubtopicSheet";
import { TopicGrid, type Topic } from "./TopicGrid";
import { WeekCard } from "./WeekCard";
import { WriteInvite } from "./WriteInvite";

/** The home page's interactive part: continue reading, this week, and the topics. */
export function Library() {
  const router = useRouter();
  const [open, setOpen] = useState<Topic | null>(null);
  const readCount = readPassageIds(useHistory()).size;
  const sharedCount = useSharedLibrary().length;

  const read = (selection: Selection) => {
    setOpen(null);
    const id = choosePassage(selection);
    if (id) router.push(`/read/${id}`);
  };

  const surprise = () => {
    const topic = topics[Math.floor(Math.random() * topics.length)];
    read({ topicId: topic.id, subtopicId: null });
  };

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <ContinueCard onSurprise={surprise} />
        <WeekCard onSurprise={surprise} />
      </div>

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="font-heading text-2xl font-bold text-primary">The library</h2>
        <p className="font-serif text-[17px] text-muted-foreground italic">
          {topics.length} topics · {library.length} passages
          {sharedCount > 0 && ` · ${sharedCount} from readers`} · {readCount} read
        </p>
        <span aria-hidden="true" className="h-px min-w-12 flex-1 self-center bg-linear-to-r from-gold to-transparent" />
      </div>

      <TopicGrid onOpen={setOpen} />
      <WriteInvite />
      <SubtopicSheet topic={open} onClose={() => setOpen(null)} onChoose={read} />
    </>
  );
}
