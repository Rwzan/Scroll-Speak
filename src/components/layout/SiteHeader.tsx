"use client";

import { BookMarkedIcon, ChartColumnIcon, FeatherIcon, FlameIcon, LibraryIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { UserMenu } from "@/components/account/UserMenu";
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
  { href: "/", label: "Library", Icon: LibraryIcon },
  { href: "/generate", label: "Write", Icon: FeatherIcon },
  { href: "/words", label: "My words", Icon: BookMarkedIcon },
  { href: "/account", label: "Progress", Icon: ChartColumnIcon },
] as const;

function DueBadge({ due, className }: { due: number; className?: string }) {
  if (due <= 0) return null;
  return (
    <Badge className={cn("h-5 min-w-5 rounded-full bg-primary px-1.5 font-sans text-xs tracking-normal text-primary-foreground shadow-xs", className)}>
      <span className="sr-only">, </span>
      {due}
      <span className="sr-only"> due</span>
    </Badge>
  );
}

/**
 * The header on every non-reader page. On phones and small tablets the links move to a tab bar
 * at the bottom (thumb reach, and three links plus the streak and theme don't
 * fit in one row on a 360px screen); from md up they sit in the header.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const history = useHistory();
  const words = useWordList();
  const minute = useNow();
  const days = minute ? streak(history, new Date((minute + 1) * 60_000)) : 0;
  const due = minute ? dueWords(words, new Date((minute + 1) * 60_000)).length : 0;

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border/80 bg-page/95 shadow-[0_1px_0_0_color-mix(in_srgb,var(--gold)_18%,transparent)] backdrop-blur supports-backdrop-filter:bg-page/80">
        <div className="mx-auto flex h-[60px] max-w-[1200px] items-center gap-3 px-4 sm:h-[68px] sm:gap-7 sm:px-8">
          <Link href="/" className="group -m-1.5 flex items-center gap-2.5 p-1.5" aria-label="Scroll & Speak, home">
            <motion.span
              whileHover={{ rotate: 18, scale: 1.06 }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: "spring", stiffness: 360, damping: 22 }}
              className="inline-flex"
            >
              <Rosette className="size-8 drop-shadow-[0_1px_4px_color-mix(in_srgb,var(--gold)_30%,transparent)]" />
            </motion.span>
            <span className="font-heading text-[17px] font-bold tracking-wide whitespace-nowrap text-primary transition-colors group-hover:text-foreground max-[399px]:sr-only md:max-lg:sr-only min-[380px]:text-[19px] sm:text-[21px]">
              Scroll &amp; Speak
            </span>
          </Link>

          <nav aria-label="Main" className="flex gap-1 font-heading text-[13px] font-semibold tracking-[0.08em] max-md:hidden lg:gap-4">
            {NAV.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-2 px-2 py-2 whitespace-nowrap text-muted-foreground uppercase transition-colors hover:text-foreground",
                    active && "text-primary hover:text-primary",
                  )}
                >
                  {label}
                  {href === "/words" && <DueBadge due={due} />}
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      aria-hidden="true"
                      className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-linear-to-r from-gold/60 via-gold to-gold/60 shadow-[0_0_8px_color-mix(in_srgb,var(--gold)_65%,transparent)]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Only once there is a streak: no "0" greeting a new reader. Progress is in the nav either way. */}
            {days > 0 && (
              <Link
                href="/account"
                className="flex h-11 items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 text-base transition-all duration-200 hover:border-gold hover:shadow-[0_0_16px_-6px_var(--gold)] sm:gap-2 sm:px-3.5"
              >
                <FlameIcon className="size-[18px] fill-gold/30 text-gold" aria-hidden="true" />
                {/* Named by its text ("3-day streak (your progress)"), so voice control can say what it shows. */}
                <span>
                  <b className="font-semibold">{days}</b>
                  <span className="max-lg:hidden">-day streak</span>
                  <span className="lg:hidden"> {days === 1 ? "day" : "days"}</span>
                  <span className="sr-only">(your progress)</span>
                </span>
              </Link>
            )}
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      {/* Below md: a tab bar at the bottom, outside the header (its backdrop blur would trap position: fixed). */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-page/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-page/85 md:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-4">
          {NAV.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-full flex-col items-center justify-center gap-1 font-heading text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase transition-colors",
                    active && "text-primary",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-indicator"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      aria-hidden="true"
                      className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-gold shadow-[0_0_8px_color-mix(in_srgb,var(--gold)_60%,transparent)]"
                    />
                  )}
                  <span className="relative">
                    <Icon className="size-[22px]" aria-hidden="true" />
                    {href === "/words" && <DueBadge due={due} className="absolute -top-2 -right-3.5" />}
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
