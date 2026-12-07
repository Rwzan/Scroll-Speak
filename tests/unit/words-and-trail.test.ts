import { describe, expect, it } from "vitest";
import { EMPTY_TRAIL, forwardOf, MAX_TRAIL, previousOf, visit } from "@/lib/trail";
import { BOX_INTERVAL_DAYS, dueWords, EMPTY_WORDS, hasWord, removeWord, reviewWord, saveWord, WordList } from "@/lib/words";

const now = new Date("2026-12-07T10:00:00Z");
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const axis = { term: "axis", definition: "the imaginary line", arabic: "محور", passageId: "p", source: "vocabulary" as const };

describe("word list", () => {
  it("saves a word due now, once (case-insensitive)", () => {
    let list = saveWord(EMPTY_WORDS, axis, now);
    list = saveWord(list, { ...axis, term: " Axis " }, now);
    expect(list.words).toHaveLength(1);
    expect(list.words[0]).toMatchObject({ term: "axis", box: 1, reviews: 0, dueAt: now.toISOString() });
    expect(hasWord(list, "AXIS")).toBe(true);
    expect(WordList.safeParse(list).success).toBe(true);
  });

  it("removes a word", () => {
    expect(removeWord(saveWord(EMPTY_WORDS, axis, now), "Axis").words).toEqual([]);
  });

  it("moves a known word up a box and schedules it later", () => {
    let list = saveWord(EMPTY_WORDS, axis, now);
    list = reviewWord(list, "axis", true, now);
    expect(list.words[0]).toMatchObject({ box: 2, reviews: 1 });
    expect(dueWords(list, now)).toHaveLength(0);
    expect(dueWords(list, later(BOX_INTERVAL_DAYS[1]))).toHaveLength(1);
  });

  it("sends a missed word back to box 1, due again now", () => {
    let list = saveWord(EMPTY_WORDS, axis, now);
    list = reviewWord(reviewWord(list, "axis", true, now), "axis", true, now);
    list = reviewWord(list, "axis", false, now);
    expect(list.words[0].box).toBe(1);
    expect(dueWords(list, now)).toHaveLength(1);
  });

  it("caps the box at 5", () => {
    let list = saveWord(EMPTY_WORDS, axis, now);
    for (let i = 0; i < 8; i++) list = reviewWord(list, "axis", true, now);
    expect(list.words[0].box).toBe(5);
  });

  it("lists due words, longest-waiting first", () => {
    let list = saveWord(EMPTY_WORDS, { ...axis, term: "late" }, later(-1));
    list = saveWord(list, { ...axis, term: "early" }, later(-3));
    list = saveWord(list, { ...axis, term: "future" }, now);
    list = reviewWord(list, "future", true, now); // due tomorrow
    expect(dueWords(list, now).map((w) => w.term)).toEqual(["early", "late"]);
  });
});

describe("reading trail (Previous / Next)", () => {
  const walk = (...ids: string[]) => ids.reduce(visit, EMPTY_TRAIL);

  it("records passages in order", () => {
    const t = walk("a", "b", "c");
    expect(t).toEqual({ ids: ["a", "b", "c"], cursor: 2 });
    expect(previousOf(t)).toBe("b");
    expect(forwardOf(t)).toBeNull();
  });

  it("steps back and forward without rewriting the trail", () => {
    let t = walk("a", "b", "c");
    t = visit(t, "b"); // Previous
    expect(t).toEqual({ ids: ["a", "b", "c"], cursor: 1 });
    expect(forwardOf(t)).toBe("c");
    t = visit(t, "c"); // Next goes forward again
    expect(t.cursor).toBe(2);
  });

  it("drops the forward part when a new passage is opened after going back", () => {
    let t = walk("a", "b", "c");
    t = visit(visit(t, "b"), "x");
    expect(t).toEqual({ ids: ["a", "b", "x"], cursor: 2 });
  });

  it("ignores re-visiting the current passage", () => {
    const t = walk("a", "b");
    expect(visit(t, "b")).toBe(t);
  });

  it("has nothing before the first passage", () => {
    expect(previousOf(walk("a"))).toBeNull();
    expect(previousOf(EMPTY_TRAIL)).toBeNull();
  });

  it(`keeps at most ${MAX_TRAIL} passages`, () => {
    const ids = Array.from({ length: MAX_TRAIL + 10 }, (_, i) => `p${i}`);
    const t = walk(...ids);
    expect(t.ids).toHaveLength(MAX_TRAIL);
    expect(t.ids.at(-1)).toBe(ids.at(-1));
    expect(t.cursor).toBe(MAX_TRAIL - 1);
  });
});
