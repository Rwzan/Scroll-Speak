"use client";

import {
  CheckIcon,
  CloudIcon,
  FlameIcon,
  HardDriveIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { getPassage, getTopic, library, topics } from "@/content";
import { useAccount } from "@/lib/account";
import {
  lookUpPassage,
  useHistory,
  useMyPassages,
  useWordList,
} from "@/lib/history";
import {
  dayKey,
  longestStreak,
  quizScore,
  readingCalendar,
  readingsByDay,
  streak,
  topicProgress,
  totals,
  type CalendarDay,
  type History,
  type ReadingRecord,
} from "@/lib/progress";
import { useSharedLibrary } from "@/lib/shared-library";
import { cn } from "@/lib/utils";
import { Avatar, DeleteAccountButton, useSignOut } from "./AccountActions";

const noSubscribe = () => () => {};
/** Today on the client; null while prerendering (history lives in this browser). */
const useToday = () =>
  useSyncExternalStore(
    noSubscribe,
    () => new Date().toDateString(),
    () => null,
  );

const HISTORY_PAGE = 20;
const WEEKS = 12;

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

function Section({
  id,
  title,
  children,
  className,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "page-frame flex flex-col gap-4 rounded-lg border border-border bg-page p-5 [--frame-bg:var(--page)] sm:p-6",
        className,
      )}
    >
      <h2
        id={id}
        className="font-heading text-xs font-semibold tracking-[0.14em] text-primary uppercase"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-card px-4 py-3">
      <dt className="order-2 text-sm text-muted-foreground">{label}</dt>
      <dd className="order-1 font-heading text-[28px] leading-tight font-bold text-primary">
        {value}
      </dd>
      {detail && (
        <dd className="order-3 text-sm text-muted-foreground">{detail}</dd>
      )}
    </div>
  );
}

// ── Reading calendar ─────────────────────────────────────────────────────────

const LEVELS = [
  "border border-dashed border-ornament-line",
  "bg-primary/35",
  "bg-primary/65",
  "bg-primary",
];
const level = (count: number) => Math.min(count, 3);
const monthName = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { month: "short" });
const longDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

function ReadingCalendar({ weeks }: { weeks: CalendarDay[][] }) {
  const days = weeks.flat().filter((d) => d.count > 0).length;
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <div
          role="img"
          aria-label={`Reading days in the last ${WEEKS} weeks: ${days}`}
          className="grid w-max grid-flow-col grid-rows-[auto_repeat(7,1fr)] gap-1 [--cell:clamp(16px,4.6vw,22px)]"
        >
          {["", "Mon", "", "Wed", "", "Fri", "", ""].map((label, i) => (
            <span
              key={`d${i}`}
              aria-hidden="true"
              className="flex h-(--cell) items-center pr-1 text-xs text-muted-foreground first:h-5"
            >
              {label}
            </span>
          ))}
          {weeks.map((week, w) => {
            const first = week[0].date;
            // A month name where a month starts, unless the last one is too close to fit.
            const starts = (i: number) =>
              i === 0 ||
              weeks[i][0].date.slice(5, 7) !== weeks[i - 1][0].date.slice(5, 7);
            const newMonth =
              starts(w) &&
              !(
                w > 0 &&
                [1, 2].some((back) => w - back >= 0 && starts(w - back))
              );
            return [
              <span
                key={`m${first}`}
                aria-hidden="true"
                className="h-5 w-(--cell) overflow-visible text-xs whitespace-nowrap text-muted-foreground"
              >
                {newMonth ? monthName(first) : ""}
              </span>,
              ...week.map((d) => (
                <span
                  key={d.date}
                  title={
                    d.isFuture
                      ? undefined
                      : `${longDate(d.date)}: ${d.count ? plural(d.count, "passage") : "no reading"}`
                  }
                  className={cn(
                    "size-(--cell) rounded-[5px]",
                    LEVELS[level(d.count)],
                    d.isFuture && "opacity-0",
                  )}
                />
              )),
            ];
          })}
        </div>
      </div>
      <p
        aria-hidden="true"
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
      >
        Less
        {LEVELS.map((c) => (
          <span key={c} className={cn("size-3 rounded-[3px]", c)} />
        ))}
        More
      </p>
    </div>
  );
}

// ── Topics ───────────────────────────────────────────────────────────────────

function TopicBreakdown({ history }: { history: History }) {
  const generatedByTopic = useMemo(() => {
    const ids = new Map<string, Set<string>>();
    for (const r of history.readings) {
      if (getPassage(r.passageId)) continue;
      ids.set(r.topicId, (ids.get(r.topicId) ?? new Set()).add(r.passageId));
    }
    return ids;
  }, [history]);

  return (
    <ul className="grid gap-x-8 gap-y-3 sm:max-lg:grid-cols-2">
      {topics.map((t) => {
        const { read, total } = topicProgress(library, history, t.id);
        const extra = generatedByTopic.get(t.id)?.size ?? 0;
        return (
          <li key={t.id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-heading text-[15px] font-semibold">
                {t.name}
              </span>
              <span className="text-sm text-muted-foreground">
                {read} of {total}
                {extra > 0 && ` · +${extra} from readers`}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${t.name}: ${read} of ${total} library passages read`}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={read}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                style={{ width: `${total ? (read / total) * 100 : 0}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ── History ──────────────────────────────────────────────────────────────────

function dayHeading(date: string, today: Date) {
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date === dayKey(today)) return "Today";
  if (date === dayKey(yesterday)) return "Yesterday";
  return longDate(date);
}

function ReadingItem({
  reading,
  title,
}: {
  reading: ReadingRecord;
  title: string | undefined;
}) {
  const topic = getTopic(reading.topicId);
  const time = new Date(reading.completedAt).toLocaleTimeString("en-GB", {
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: topic?.color }}
      />
      <div className="min-w-0 flex-1">
        <Link
          href={`/read/${reading.passageId}`}
          className="block truncate font-serif text-lg font-medium underline-offset-4 hover:underline"
        >
          {title ?? "A passage written by AI"}
        </Link>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span>{time}</span>
          {topic && <span>· {topic.name}</span>}
          {reading.saidCount > 0 && (
            <span>
              · {reading.saidCount} of {reading.wordCount} words said
            </span>
          )}
          {reading.quizCorrect === true && (
            <span className="flex items-center gap-0.5">
              ·{" "}
              <CheckIcon className="size-3.5 text-success" aria-hidden="true" />{" "}
              Question right
            </span>
          )}
          {reading.quizCorrect === false && (
            <span className="flex items-center gap-0.5">
              ·{" "}
              <XIcon className="size-3.5 text-word-missed" aria-hidden="true" />{" "}
              Question missed
            </span>
          )}
        </p>
      </div>
      <Link
        href={`/read/${reading.passageId}`}
        aria-label={`Read “${title ?? "this passage"}” again`}
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "size-10 shrink-0 rounded-full",
        )}
      >
        <RotateCcwIcon className="size-4" aria-hidden="true" />
      </Link>
    </li>
  );
}

function ReadingHistory({ history, today }: { history: History; today: Date }) {
  const mine = useMyPassages();
  const shared = useSharedLibrary();
  const [shown, setShown] = useState(HISTORY_PAGE);
  const titles = useMemo(
    () => new Map(shared.map((p) => [p.id, p.title])),
    [shared],
  );
  const titleOf = (id: string) =>
    lookUpPassage(id, mine)?.title ?? titles.get(id);

  // The newest `shown` readings, still grouped by day.
  const visible = readingsByDay(history).reduce<
    { date: string; readings: ReadingRecord[] }[]
  >((out, g) => {
    const left = shown - out.reduce((n, o) => n + o.readings.length, 0);
    return left > 0
      ? [...out, { ...g, readings: g.readings.slice(0, left) }]
      : out;
  }, []);

  return (
    <div className="flex flex-col gap-4">
      {visible.map((g) => (
        <div key={g.date} className="flex flex-col">
          <h3 className="font-heading text-sm font-semibold tracking-wide text-muted-foreground">
            {dayHeading(g.date, today)}
          </h3>
          <ul>
            {g.readings.map((r) => (
              <ReadingItem
                key={`${r.passageId}|${r.completedAt}`}
                reading={r}
                title={titleOf(r.passageId)}
              />
            ))}
          </ul>
        </div>
      ))}
      {history.readings.length > shown && (
        <Button
          variant="outline"
          onClick={() => setShown((n) => n + HISTORY_PAGE)}
          className="h-11 self-center rounded-full bg-transparent px-6"
        >
          Show more
        </Button>
      )}
    </div>
  );
}

// ── Account ──────────────────────────────────────────────────────────────────

function AccountSection() {
  const account = useAccount();
  const signOut = useSignOut();

  if (account.status === "signed-in") {
    const { user } = account;
    return (
      <Section id="account-title" title="Account">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar user={user} className="size-14 text-2xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-lg font-semibold">
              {user.name}
            </p>
            <p className="truncate text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <p className="flex items-center gap-2 text-base text-muted-foreground">
          <CloudIcon className="size-4 shrink-0 text-gold" aria-hidden="true" />
          Your history, streak and saved words sync on every device you sign in
          on.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={signOut}
            className="h-11 rounded-full bg-transparent px-5"
          >
            Sign out
          </Button>
          <DeleteAccountButton className="bg-transparent" />
        </div>
        <p className="text-sm text-muted-foreground">
          What we store and why:{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            privacy
          </Link>
          .
        </p>
      </Section>
    );
  }

  if (account.status === "signed-out") {
    return (
      <Section id="account-title" title="Saved in this browser">
        <p className="flex items-start gap-2 text-base">
          <HardDriveIcon
            className="mt-1 size-4 shrink-0 text-gold"
            aria-hidden="true"
          />
          Your progress is kept in this browser only. Sign in to keep it on
          every device; what you’ve read here comes with you.
        </p>
        <Link
          href="/signin?next=%2Faccount"
          className={cn(
            buttonVariants(),
            "seal h-11 self-start rounded-full px-6 font-heading tracking-wide",
          )}
        >
          Sign in
        </Link>
      </Section>
    );
  }

  return null;
}

// ── The page ─────────────────────────────────────────────────────────────────

/** /account: streaks, totals, the reading calendar, topics, history, and the account. */
export function ProgressOverview() {
  const history = useHistory();
  const words = useWordList();
  const todayKey = useToday();
  const today = todayKey ? new Date(todayKey) : null;

  const sum = totals(history);
  const quiz = quizScore(history);
  const current = today ? streak(history, today) : 0;
  const best = longestStreak(history);

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] [&>div:first-child]:max-sm:col-span-2">
        <Stat
          label="Day streak"
          value={
            <span className="flex items-center gap-1.5">
              <FlameIcon
                className={cn(
                  "size-6",
                  current > 0
                    ? "fill-gold/30 text-gold"
                    : "text-muted-foreground",
                )}
                aria-hidden="true"
              />
              {current}
            </span>
          }
          detail={`Longest: ${plural(best, "day")}`}
        />
        <Stat
          label="Passages read"
          value={sum.readings.toLocaleString("en")}
          detail={
            sum.readings !== sum.passages
              ? `${sum.passages} different`
              : undefined
          }
        />
        <Stat
          label="Words said aloud"
          value={sum.wordsSaid.toLocaleString("en")}
          detail="with Check me"
        />
        <Stat
          label="Questions right"
          value={
            quiz.answered
              ? `${Math.round((quiz.correct / quiz.answered) * 100)}%`
              : "–"
          }
          detail={
            quiz.answered
              ? `${quiz.correct} of ${quiz.answered}, first try`
              : "None answered yet"
          }
        />
        <Stat
          label="Saved words"
          value={words.words.length.toLocaleString("en")}
          detail={
            <Link href="/words" className="underline underline-offset-4">
              Review them
            </Link>
          }
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Section id="calendar-title" title={`Last ${WEEKS} weeks`}>
          {today && (
            <ReadingCalendar weeks={readingCalendar(history, today, WEEKS)} />
          )}
          <p className="text-base text-muted-foreground">
            {sum.days > 0
              ? `You’ve read on ${plural(sum.days, "day")} in all.`
              : "Finish a passage and its day fills in."}
          </p>
        </Section>

        <Section id="topics-title" title="By topic">
          <TopicBreakdown history={history} />
        </Section>
      </div>

      <Section id="history-title" title="History">
        {history.readings.length === 0 ? (
          <p className="text-lg">
            Nothing read yet.{" "}
            <Link
              href="/"
              className="text-primary underline-offset-4 hover:underline"
            >
              Choose a passage in the library
            </Link>
            .
          </p>
        ) : (
          today && <ReadingHistory history={history} today={today} />
        )}
      </Section>

      <AccountSection />
    </div>
  );
}
