"use client";

import { PlayIcon, ShuffleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getTopic } from "@/content";
import { lookUpPassage, useHistory, useMyPassages } from "@/lib/history";
import { continueReading } from "@/lib/progress";
import { requestResume } from "@/lib/reading-session";
import { cn } from "@/lib/utils";

const cardShell =
  "relative flex flex-col gap-5 overflow-hidden rounded-lg bg-[radial-gradient(120%_140%_at_20%_0%,var(--leather),var(--leather-deep)_70%)] p-6 text-leather-ink shadow-[inset_0_0_0_6px_var(--leather-rim),inset_0_0_0_7px_rgb(201_162_74/0.45)] sm:flex-row sm:items-center sm:p-7";

/** The dark "leather" card: resume the passage left mid-way, or start reading. */
export function ContinueCard({ onSurprise }: { onSurprise: () => void }) {
  const router = useRouter();
  const current = continueReading(useHistory());
  const mine = useMyPassages();
  const passage = current ? lookUpPassage(current.passageId, mine) : undefined;
  const topic = passage ? getTopic(passage.topicId) : undefined;
  const subtopic = topic?.subtopics.find((s) => s.id === passage?.subtopicId);

  if (!current || !passage || !topic) {
    return (
      <section aria-labelledby="start-title" className={cardShell}>
        <div className="flex flex-1 flex-col gap-2">
          <span className="font-heading text-xs font-semibold tracking-[0.14em] text-gold-soft">WELCOME</span>
          <h2 id="start-title" className="font-heading text-[28px] leading-tight font-semibold text-leather-ink">
            Choose a subject, or let us surprise you
          </h2>
          <p className="font-serif text-lg text-leather-mute italic">
            A curious passage will rise slowly up the page. Read it aloud at a speaker’s pace, and leave a little wiser.
          </p>
        </div>
        <Button onClick={onSurprise} className={cn("seal h-12 gap-2 rounded-full bg-seal px-6 font-heading tracking-wide text-leather-ink [--primary:var(--seal)] hover:bg-seal hover:brightness-110")}>
          <ShuffleIcon className="size-4" /> Surprise me
        </Button>
      </section>
    );
  }

  const percent = Math.round(current.progress * 100);
  const resume = () => {
    requestResume(passage.id, current.progress);
    router.push(`/read/${passage.id}`);
  };

  return (
    <section aria-labelledby="continue-title" className={cardShell}>
      <div className="flex flex-1 flex-col gap-2.5">
        <span className="font-heading text-xs font-semibold tracking-[0.14em] text-gold-soft">CONTINUE READING</span>
        <h2 id="continue-title" className="font-heading text-[28px] leading-tight font-semibold text-leather-ink">
          {passage.title}
        </h2>
        <p className="font-serif text-lg text-leather-mute italic">
          {topic.name}
          {subtopic && ` · ${subtopic.name}`}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-leather-line" aria-hidden="true">
            <div className="h-full rounded-full bg-linear-to-r from-burgundy to-gold" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-[15px] text-leather-mute tabular-nums">{percent}%</span>
        </div>
      </div>
      <Button onClick={resume} className="seal h-12 gap-2 rounded-full bg-seal px-6 font-heading tracking-wide text-leather-ink [--primary:var(--seal)] hover:bg-seal hover:brightness-110">
        <PlayIcon className="size-4 fill-current" /> Resume
      </Button>
    </section>
  );
}
