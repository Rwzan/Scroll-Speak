import { describe, expect, it } from "vitest";
import { library } from "@/content";
import {
  dayKey,
  EMPTY_HISTORY,
  History,
  longestStreak,
  readingCalendar,
  readingsByDay,
  totals,
  MAX_READINGS,
  recordCompletion,
  recordProgress,
  streak,
  topicProgress,
  weekActivity,
  weekTotals,
  type ReadingRecord,
} from "@/lib/progress";

/** Local noon on the given date, so time zones don't shift the day. */
const day = (iso: string) => new Date(`${iso}T12:00:00`);
const done = (passageId: string, date: string, saidCount = 0): ReadingRecord => ({
  passageId,
  topicId: library.find((p) => p.id === passageId)?.topicId ?? "space",
  completedAt: day(date).toISOString(),
  saidCount,
  wordCount: 90,
});
const withReadings = (...readings: ReadingRecord[]) => readings.reduce(recordCompletion, EMPTY_HISTORY);

describe("history schema", () => {
  it("accepts the empty history and rejects a wrong version", () => {
    expect(History.parse(EMPTY_HISTORY)).toEqual(EMPTY_HISTORY);
    expect(History.safeParse({ v: 2, readings: [], inProgress: null }).success).toBe(false);
  });
});

describe("recording", () => {
  it("finishing a passage clears its continue-reading entry, but not another passage's", () => {
    let h = recordProgress(EMPTY_HISTORY, "a-day-longer-than-a-year", 0.5, day("2026-12-07"));
    expect(h.inProgress?.passageId).toBe("a-day-longer-than-a-year");
    h = recordCompletion(h, done("the-planet-that-could-float", "2026-12-07"));
    expect(h.inProgress?.passageId).toBe("a-day-longer-than-a-year");
    h = recordCompletion(h, done("a-day-longer-than-a-year", "2026-12-07"));
    expect(h.inProgress).toBeNull();
  });

  it("only remembers a place worth resuming", () => {
    expect(recordProgress(EMPTY_HISTORY, "x", 0.01, new Date()).inProgress).toBeNull();
    expect(recordProgress(EMPTY_HISTORY, "x", 0.99, new Date()).inProgress).toBeNull();
    const h = recordProgress(EMPTY_HISTORY, "x", 0.4, new Date());
    expect(h.inProgress?.progress).toBe(0.4);
    // moving back to the start forgets it
    expect(recordProgress(h, "x", 0, new Date()).inProgress).toBeNull();
  });

  it(`keeps at most ${MAX_READINGS} readings, newest last`, () => {
    let h = EMPTY_HISTORY;
    for (let i = 0; i < MAX_READINGS + 5; i++) h = recordCompletion(h, { ...done("x", "2026-12-07"), wordCount: i });
    expect(h.readings).toHaveLength(MAX_READINGS);
    expect(h.readings.at(-1)?.wordCount).toBe(MAX_READINGS + 4);
  });
});

describe("topicProgress", () => {
  it("counts distinct passages read in a topic", () => {
    const h = withReadings(
      done("a-day-longer-than-a-year", "2026-12-01"),
      done("a-day-longer-than-a-year", "2026-12-02"), // read twice: counts once
      done("the-planet-that-could-float", "2026-12-03"),
    );
    expect(topicProgress(library, h, "space")).toEqual({ read: 2, total: 4 });
    expect(topicProgress(library, h, "body")).toEqual({ read: 0, total: 4 });
  });
});

describe("week and streak", () => {
  const sunday = day("2026-12-06"); // a Sunday
  const monday = day("2026-12-07");

  it("lists Monday to Sunday with active days, today and future days", () => {
    const h = withReadings(done("x", "2026-12-07"), done("y", "2026-12-09"));
    const week = weekActivity(h, day("2026-12-09")); // Wednesday
    expect(week.map((d) => d.label).join("")).toBe("MTWTFSS");
    expect(week[0]).toMatchObject({ date: "2026-12-07", active: true, isToday: false, isFuture: false });
    expect(week[2]).toMatchObject({ date: "2026-12-09", active: true, isToday: true });
    expect(week[3]).toMatchObject({ isFuture: true, active: false });
  });

  it("starts the week on Monday even on a Sunday", () => {
    expect(weekActivity(EMPTY_HISTORY, sunday)[0].date).toBe("2026-11-30");
    expect(weekActivity(EMPTY_HISTORY, sunday)[6].isToday).toBe(true);
  });

  it("counts consecutive days back from today", () => {
    const h = withReadings(done("a", "2026-12-05"), done("b", "2026-12-06"), done("c", "2026-12-07"));
    expect(streak(h, monday)).toBe(3);
  });

  it("keeps yesterday's streak alive until today ends", () => {
    const h = withReadings(done("a", "2026-12-05"), done("b", "2026-12-06"));
    expect(streak(h, monday)).toBe(2);
  });

  it("is broken by a missed day", () => {
    const h = withReadings(done("a", "2026-12-04"), done("b", "2026-12-06"));
    expect(streak(h, day("2026-12-08"))).toBe(0);
    expect(streak(EMPTY_HISTORY, monday)).toBe(0);
  });

  it("totals this week's passages and words said", () => {
    const h = withReadings(done("a", "2026-12-06", 40), done("b", "2026-12-07", 25), done("c", "2026-12-08", 10));
    expect(weekTotals(h, day("2026-12-08"))).toEqual({ passages: 2, wordsSaid: 35 });
  });

  it("uses the local calendar day", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("account page numbers", () => {
  it("finds the longest run of reading days, across months", () => {
    const h = withReadings(
      done("a", "2026-10-30"),
      done("b", "2026-10-31"),
      done("c", "2026-11-01"),
      done("d", "2026-11-01"),
      done("e", "2026-11-05"),
      done("f", "2026-11-06"),
    );
    expect(longestStreak(h)).toBe(3);
    expect(longestStreak(EMPTY_HISTORY)).toBe(0);
  });

  it("totals readings, distinct passages, words said and days", () => {
    const h = withReadings(done("a", "2026-12-01", 10), done("a", "2026-12-02", 20), done("b", "2026-12-02", 5));
    expect(totals(h)).toEqual({ readings: 3, passages: 2, wordsSaid: 35, days: 2 });
  });

  it("lays out the last weeks Monday first, ending this week, with counts", () => {
    const h = withReadings(done("a", "2026-12-07"), done("b", "2026-12-07"), done("c", "2026-11-20"));
    const cal = readingCalendar(h, day("2026-12-09"), 4); // a Wednesday
    expect(cal).toHaveLength(4);
    expect(cal.every((w) => w.length === 7)).toBe(true);
    expect(cal[0][0].date).toBe("2026-11-16");
    expect(cal[3][0]).toMatchObject({ date: "2026-12-07", count: 2, isFuture: false });
    expect(cal[0][4]).toMatchObject({ date: "2026-11-20", count: 1 });
    expect(cal[3][3].isFuture).toBe(true);
  });

  it("groups readings by day, newest first", () => {
    const h = withReadings(done("a", "2026-12-01"), done("b", "2026-12-03"), done("c", "2026-12-03"));
    const groups = readingsByDay(h);
    expect(groups.map((g) => g.date)).toEqual(["2026-12-03", "2026-12-01"]);
    expect(groups[0].readings).toHaveLength(2);
  });
});
