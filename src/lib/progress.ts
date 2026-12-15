import { z } from "zod";
import type { Passage } from "@/lib/schemas/passage";

/**
 * Reading history and the numbers the home page shows from it: continue
 * reading, progress per topic, the weekly streak. Pure functions; storage is
 * in lib/history.ts. (ARCHITECTURE.md §3.7)
 */

export const ReadingRecord = z.object({
  passageId: z.string(),
  topicId: z.string(),
  /** ISO time the passage was finished. */
  completedAt: z.string(),
  /** Words recognised by "Check me" (0 if not used). */
  saidCount: z.number().int().min(0),
  wordCount: z.number().int().min(0),
  /** The comprehension question, if it was answered: right first time or not. */
  quizCorrect: z.boolean().optional(),
});

export const InProgress = z.object({
  passageId: z.string(),
  /** 0–1, where the reader left off. */
  progress: z.number().min(0).max(1),
  updatedAt: z.string(),
});

export const History = z.object({
  v: z.literal(1),
  readings: z.array(ReadingRecord),
  inProgress: InProgress.nullable(),
});

export type ReadingRecord = z.infer<typeof ReadingRecord>;
export type InProgress = z.infer<typeof InProgress>;
export type History = z.infer<typeof History>;

export const EMPTY_HISTORY: History = { v: 1, readings: [], inProgress: null };

/** Keep the history small: the newest readings win. */
export const MAX_READINGS = 1000;

/** Resume only between these fractions: not at the very start, not when basically finished. */
export const RESUME_MIN = 0.03;
export const RESUME_MAX = 0.95;

/** Local calendar day "YYYY-MM-DD" (the streak follows the reader's own days, not UTC). */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function recordCompletion(history: History, record: ReadingRecord): History {
  const readings = [...history.readings, record].slice(-MAX_READINGS);
  // Finishing a passage clears its "continue reading".
  const inProgress = history.inProgress?.passageId === record.passageId ? null : history.inProgress;
  return { ...history, readings, inProgress };
}

/**
 * Stores the first answer to the question on the latest reading of that
 * passage. Later answers (after seeing the explanation) don't change the score.
 */
export function recordQuiz(history: History, passageId: string, correct: boolean): History {
  const i = history.readings.findLastIndex((r) => r.passageId === passageId);
  if (i < 0 || history.readings[i].quizCorrect !== undefined) return history;
  const readings = history.readings.with(i, { ...history.readings[i], quizCorrect: correct });
  return { ...history, readings };
}

/** Questions answered, and how many right first time. */
export function quizScore(history: History): { answered: number; correct: number } {
  const answered = history.readings.filter((r) => r.quizCorrect !== undefined);
  return { answered: answered.length, correct: answered.filter((r) => r.quizCorrect).length };
}

export function recordProgress(history: History, passageId: string, progress: number, now: Date): History {
  if (progress < RESUME_MIN || progress > RESUME_MAX) {
    // Too early to be worth resuming, or effectively done: forget this passage's place.
    return history.inProgress?.passageId === passageId ? { ...history, inProgress: null } : history;
  }
  return { ...history, inProgress: { passageId, progress, updatedAt: now.toISOString() } };
}

/** The passage to offer under "Continue reading", if any. */
export function continueReading(history: History): InProgress | null {
  return history.inProgress;
}

export function readPassageIds(history: History): Set<string> {
  return new Set(history.readings.map((r) => r.passageId));
}

export type TopicProgress = { read: number; total: number };

/** Distinct passages read in a topic, out of the curated ones. */
export function topicProgress(library: readonly Passage[], history: History, topicId: string): TopicProgress {
  const read = readPassageIds(history);
  const inTopic = library.filter((p) => p.topicId === topicId);
  return { read: inTopic.filter((p) => read.has(p.id)).length, total: inTopic.length };
}

export type WeekDay = {
  date: string;
  /** One-letter label, Monday first. */
  label: string;
  active: boolean;
  isToday: boolean;
  isFuture: boolean;
};

const LABELS = ["M", "T", "W", "T", "F", "S", "S"];

function activeDays(history: History): Set<string> {
  return new Set(history.readings.map((r) => dayKey(new Date(r.completedAt))));
}

/** This week, Monday to Sunday, with the days a passage was finished. */
export function weekActivity(history: History, today: Date): WeekDay[] {
  const active = activeDays(history);
  const mondayOffset = (today.getDay() + 6) % 7; // 0 = Monday
  const monday = addDays(today, -mondayOffset);
  const todayKey = dayKey(today);
  return LABELS.map((label, i) => {
    const date = dayKey(addDays(monday, i));
    return { date, label, active: active.has(date), isToday: date === todayKey, isFuture: date > todayKey };
  });
}

/**
 * Days in a row with at least one finished passage, counting back from today.
 * A streak survives until the end of today: if nothing was read yet today,
 * it counts back from yesterday.
 */
export function streak(history: History, today: Date): number {
  const active = activeDays(history);
  let day = active.has(dayKey(today)) ? today : addDays(today, -1);
  let count = 0;
  while (active.has(dayKey(day))) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

/** Passages finished and words said this week (Monday to today). */
export function weekTotals(history: History, today: Date): { passages: number; wordsSaid: number } {
  const days = new Set(weekActivity(history, today).map((d) => d.date));
  const thisWeek = history.readings.filter((r) => days.has(dayKey(new Date(r.completedAt))));
  return { passages: thisWeek.length, wordsSaid: thisWeek.reduce((n, r) => n + r.saidCount, 0) };
}

// ── The /account page: totals, the longest streak and the reading calendar ──

/** The longest run of consecutive reading days ever. */
export function longestStreak(history: History): number {
  const days = [...activeDays(history)].sort();
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of days) {
    const [y, m, d] = day.split("-").map(Number);
    const yesterday = dayKey(addDays(new Date(y, m - 1, d), -1));
    run = previous === yesterday ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

export type Totals = {
  /** Passages finished, counting a re-read again. */
  readings: number;
  /** Different passages finished. */
  passages: number;
  wordsSaid: number;
  /** Days with at least one finished passage. */
  days: number;
};

export function totals(history: History): Totals {
  return {
    readings: history.readings.length,
    passages: readPassageIds(history).size,
    wordsSaid: history.readings.reduce((n, r) => n + r.saidCount, 0),
    days: activeDays(history).size,
  };
}

export type CalendarDay = { date: string; count: number; isFuture: boolean };

/**
 * The last `weeks` weeks as columns of seven days, Monday first, ending with
 * this week: how many passages were finished each day.
 */
export function readingCalendar(history: History, today: Date, weeks = 12): CalendarDay[][] {
  const counts = new Map<string, number>();
  for (const r of history.readings) {
    const key = dayKey(new Date(r.completedAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const todayKey = dayKey(today);
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const first = addDays(monday, -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = dayKey(addDays(first, w * 7 + d));
      return { date, count: counts.get(date) ?? 0, isFuture: date > todayKey };
    }),
  );
}

export type DayOfReadings = { date: string; readings: ReadingRecord[] };

/** Readings newest first, grouped by the reader's local day. */
export function readingsByDay(history: History): DayOfReadings[] {
  const groups: DayOfReadings[] = [];
  const newest = [...history.readings].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  for (const r of newest) {
    const date = dayKey(new Date(r.completedAt));
    const last = groups.at(-1);
    if (last?.date === date) last.readings.push(r);
    else groups.push({ date, readings: [r] });
  }
  return groups;
}
