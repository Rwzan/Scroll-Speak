"use client";

import { FlameIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { useHistory, useWordList } from "@/lib/history";
import { streak } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { dueWords } from "@/lib/words";

/** "Now", fixed on the server so the first client render matches. */
const noSubscribe = () => () => {};
const useNow = () => useSyncExternalStore(noSubscribe, () => Math.floor(Date.now() / 60_000), () => 0);

function Rosette({ className }: { className?: string }) {
  const angles = [0, 90, 180, 270];
  return (
    <svg viewBox="-32 -32 64 64" aria-hidden="true" className={className}>
      <g className="fill-primary">
        {angles.map((a) => (
          <path key={a} d="M0 -12q8 -10 0 -19q-8 9 0 19z" transform={`rotate(${a})`} opacity=".55" />
        ))}
        {angles.map((a) => (
          <ellipse key={`e${a}`} rx="3.6" ry="8" cy="-8" transform={`rotate(${a + 45})`} />
        ))}
      </g>
      <circle r="4.5" className="fill-gold" />
    </svg>
  );
}

const NAV = [
  { href: "/", label: "Library" },
  { href: "/generate", label: "Write" },
  { href: "/words", label: "My words" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const history = useHistory();
  const words = useWordList();
  const minute = useNow();
  const days = minute ? streak(history, new Date((minute + 1) * 60_000)) : 0;
  const due = minute ? dueWords(words, new Date((minute + 1) * 60_000)).length : 0;

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-page/95 backdrop-blur supports-backdrop-filter:bg-page/80">
      <div className="mx-auto flex h-[68px] max-w-[1200px] items-center gap-4 px-4 sm:gap-7 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Scroll & Speak, home">
          <Rosette className="size-8" />
          <span className="font-heading text-[21px] font-bold tracking-wide text-primary max-sm:hidden">Scroll &amp; Speak</span>
        </Link>

        <nav aria-label="Main" className="flex gap-1 font-heading text-[13px] font-semibold tracking-[0.08em] sm:gap-4">
          {NAV.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 border-b-2 border-transparent px-1.5 py-2 text-muted-foreground uppercase hover:text-foreground",
                  active && "border-gold text-primary hover:text-primary",
                )}
              >
                {label}
                {href === "/words" && due > 0 && (
                  <Badge className="h-5 min-w-5 rounded-full bg-primary px-1.5 font-sans text-xs tracking-normal text-primary-foreground">
                    <span className="sr-only">, </span>
                    {due}
                    <span className="sr-only"> due</span>
                  </Badge>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <p
            className="flex h-10 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-base"
            aria-label={days > 0 ? `${days}-day reading streak` : "No reading streak yet"}
          >
            <FlameIcon className={cn("size-[18px]", days > 0 ? "fill-gold/30 text-gold" : "text-muted-foreground")} aria-hidden="true" />
            <span aria-hidden="true">
              <b className="font-semibold">{days}</b>
              <span className="max-sm:hidden">-day streak</span>
            </span>
          </p>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
