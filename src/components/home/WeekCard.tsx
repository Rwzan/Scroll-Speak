"use client";

import { ShuffleIcon } from "lucide-react";
import { motion } from "motion/react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useHistory } from "@/lib/history";
import { streak, weekActivity, weekTotals } from "@/lib/progress";
import { cn } from "@/lib/utils";

const noSubscribe = () => () => {};
/** Today's date key on the client; null on the server (no "today" while prerendering). */
const useToday = () => useSyncExternalStore(noSubscribe, () => new Date().toDateString(), () => null);

/** "Monday" for "2026-12-14": the full name a screen reader announces. */
const dayName = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" });

/** This week: which days a passage was finished, the totals, the streak, and (optionally) Surprise me. */
export function WeekCard({ onSurprise }: { onSurprise?: () => void }) {
  const history = useHistory();
  const todayKey = useToday();
  const today = todayKey ? new Date(todayKey) : null;
  const week = today ? weekActivity(history, today) : [];
  const totals = today ? weekTotals(history, today) : { passages: 0, wordsSaid: 0 };
  const days = today ? streak(history, today) : 0;

  return (
    <motion.section
      aria-labelledby="week-title"
      initial={{ opacity: 0.94, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="page-frame flex flex-col gap-4 rounded-xl border border-border bg-page p-5 transition-colors duration-200 [--frame-bg:var(--page)] hover:border-gold/60 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="week-title" className="font-heading text-xs font-semibold tracking-[0.14em] text-primary">
          THIS WEEK
        </h2>
        <p className="font-serif text-base text-muted-foreground italic">
          {totals.passages} {totals.passages === 1 ? "passage" : "passages"} · {totals.wordsSaid} words said
        </p>
      </div>

      <ol className="grid grid-cols-7 gap-2 text-center" aria-label="Days this week">
        {(week.length ? week : Array.from({ length: 7 }, (_, i) => ({ date: String(i), label: "MTWTFSS"[i], active: false, isToday: false, isFuture: false }))).map(
          (d) => (
            <li key={d.date} className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "size-8 rounded-full border border-dashed border-ornament-line transition-transform duration-200",
                  d.active && "border-solid border-primary bg-primary shadow-[0_2px_10px_-2px_color-mix(in_srgb,var(--primary)_55%,transparent)]",
                  d.isToday && "ring-2 ring-gold ring-offset-2 ring-offset-page",
                  d.isFuture && "opacity-50",
                )}
              />
              <span className="font-heading text-[11px] font-semibold text-muted-foreground" aria-hidden="true">
                {d.label}
              </span>
              <span className="sr-only">
                {week.length ? dayName(d.date) : d.label}
                {d.isToday ? " (today)" : ""}: {d.active ? "read" : "not read"}
              </span>
            </li>
          ),
        )}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-base text-muted-foreground">
          {days > 0 ? (
            <>
              <b className="font-semibold text-foreground">{days}</b> {days === 1 ? "day" : "days"} in a row
            </>
          ) : (
            "Finish a passage to start a streak"
          )}
        </p>
        {onSurprise && (
          <Button
            variant="outline"
            onClick={onSurprise}
            className="h-11 gap-2 rounded-full bg-transparent px-5 font-heading text-sm tracking-wide transition-colors hover:border-gold"
          >
            <ShuffleIcon className="size-4 text-gold" aria-hidden="true" /> Surprise me
          </Button>
        )}
      </div>
    </motion.section>
  );
}
