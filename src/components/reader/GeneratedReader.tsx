"use client";

import { FeatherIcon, LibraryIcon } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getTopic } from "@/content";
import { useMyPassages } from "@/lib/history";
import { findPassage } from "@/lib/my-passages";
import { cn } from "@/lib/utils";
import { ReaderStage } from "./ReaderStage";
import { StageFallback } from "./StageFallback";

const noSubscribe = () => () => {};

/**
 * /read/{uuid}: a passage this browser generated, read from localStorage
 * (ARCHITECTURE.md §3.5). Phase 7 loads it from the database instead, so a
 * link also works on another device.
 */
export function GeneratedReader({ id }: { id: string }) {
  const mine = useMyPassages();
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!hydrated) return <StageFallback />;

  const passage = findPassage(mine, id);
  const topic = passage && getTopic(passage.topicId);
  if (!passage || !topic) return <NotOnThisDevice />;

  return <ReaderStage key={passage.id} passage={passage} topicName={topic.name} topicColor={topic.color} />;
}

function NotOnThisDevice() {
  const link = cn(buttonVariants({ variant: "outline" }), "h-12 gap-2 rounded-full px-6 font-heading text-[15px] tracking-wide");
  return (
    <section
      aria-label="Reading stage"
      className="fixed inset-0 z-30 grid place-items-center bg-[radial-gradient(120%_90%_at_50%_38%,var(--stage),var(--stage-deep)_72%)] p-6 text-stage-ink"
    >
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <h1 className="font-heading text-3xl font-bold text-burgundy dark:text-gold-soft">Passage not found</h1>
        <p className="font-serif text-xl text-stage-mute italic">
          Passages you write are kept in this browser. This one isn’t here, so it may have been written on another
          device or removed.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/generate" className={cn(link, "seal border-transparent bg-primary text-primary-foreground")}>
            <FeatherIcon className="size-4" /> Write a passage
          </Link>
          <Link href="/" className={link}>
            <LibraryIcon className="size-4" /> Back to the library
          </Link>
        </div>
      </div>
    </section>
  );
}
