"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { getTopic, library, topics } from "@/content";
import { useHistory } from "@/lib/history";
import type { Selection } from "@/lib/picker";
import { readPassageIds } from "@/lib/progress";
import { choosePassage } from "@/lib/reading-session";
import { useSharedLibrary } from "@/lib/shared-library";
import { Contents } from "./Contents";
import { ContinueCard } from "./ContinueCard";
import { WeekCard } from "./WeekCard";
import { WriteInvite } from "./WriteInvite";

/** The home page's interactive part: continue or start, this week, and the contents. */
export function Library() {
  const router = useRouter();
  const [opening, startOpening] = useTransition();
  const history = useHistory();
  const readCount = readPassageIds(history).size;
  const sharedCount = useSharedLibrary().length;
  const hasRead = history.readings.length > 0;
  const resuming = history.inProgress !== null;

  const read = (selection: Selection) => {
    const id = choosePassage(selection);
    if (id) startOpening(() => router.push(`/read/${id}`));
    else toast(`There’s nothing to read in ${getTopic(selection.topicId)?.name ?? "this topic"} yet. Try another chapter.`);
  };

  const surprise = () => {
    const topic = topics[Math.floor(Math.random() * topics.length)];
    read({ topicId: topic.id, subtopicId: null });
  };

  return (
    <>
      {/* "This week" appears once there is a week to show: no empty scorecard on a first visit. */}
      <div className={hasRead ? "grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]" : "grid"}>
        <ContinueCard onSurprise={surprise} surprising={opening} />
        {hasRead && <WeekCard onSurprise={resuming ? surprise : undefined} />}
      </div>

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="font-heading text-2xl font-bold tracking-wide text-primary">Contents</h2>
        <p className="font-serif text-[17px] text-muted-foreground italic">
          {topics.length} chapters · {library.length} passages
          {sharedCount > 0 && ` · ${sharedCount} from readers`}
          {readCount > 0 && ` · ${readCount} read`}
        </p>
        <span aria-hidden="true" className="hidden min-w-12 flex-1 items-center gap-2 self-center sm:flex">
          <span className="size-1.5 rotate-45 bg-gold/80" />
          <span className="h-px flex-1 bg-linear-to-r from-gold/80 via-gold/35 to-transparent" />
        </span>
      </div>

      <Contents onOpen={read} />
      <WriteInvite />
    </>
  );
}
