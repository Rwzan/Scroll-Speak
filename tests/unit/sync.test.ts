import { describe, expect, it } from "vitest";
import { EMPTY_HISTORY, recordCompletion, recordProgress, recordQuiz, type History, type ReadingRecord } from "@/lib/progress";
import { mergeData, mergeHistory, mergeWords, parseData } from "@/lib/sync";
import { EMPTY_WORDS, removeWord, reviewWord, saveWord, type WordList } from "@/lib/words";

const reading = (passageId: string, completedAt: string, extra: Partial<ReadingRecord> = {}): ReadingRecord => ({
  passageId,
  topicId: "space",
  completedAt,
  saidCount: 0,
  wordCount: 90,
  ...extra,
});
const t = (day: number, hour = 10) => new Date(Date.UTC(2026, 11, day, hour));
const word = (term: string) => ({ term, passageId: "p", source: "vocabulary" as const });

describe("mergeHistory: readings from every device", () => {
  it("is the union of both, in time order, without duplicates", () => {
    const phone = recordCompletion(recordCompletion(EMPTY_HISTORY, reading("a", "2026-12-01T10:00:00Z")), reading("b", "2026-12-03T10:00:00Z"));
    const laptop = recordCompletion(recordCompletion(EMPTY_HISTORY, reading("a", "2026-12-01T10:00:00Z")), reading("c", "2026-12-02T10:00:00Z"));
    const merged = mergeHistory(phone, laptop);
    expect(merged.readings.map((r) => r.passageId)).toEqual(["a", "c", "b"]);
    expect(mergeHistory(laptop, phone)).toEqual(merged); // order of the sides doesn't matter
  });

  it("keeps a quiz answer recorded on either device", () => {
    const base = recordCompletion(EMPTY_HISTORY, reading("a", "2026-12-01T10:00:00Z"));
    const answered = recordQuiz(base, "a", true);
    expect(mergeHistory(base, answered).readings[0].quizCorrect).toBe(true);
    expect(mergeHistory(answered, base).readings[0].quizCorrect).toBe(true);
  });

  it("continue reading: the newer place, unless that passage was finished since", () => {
    const early = recordProgress(EMPTY_HISTORY, "a", 0.3, t(1));
    const later = recordProgress(EMPTY_HISTORY, "b", 0.5, t(2));
    expect(mergeHistory(early, later).inProgress?.passageId).toBe("b");

    const finishedElsewhere = recordCompletion(EMPTY_HISTORY, reading("a", t(2).toISOString()));
    expect(mergeHistory(early, finishedElsewhere).inProgress).toBeNull();
  });

  it("a streak built on two devices is one streak", () => {
    const phone = recordCompletion(EMPTY_HISTORY, reading("a", t(1).toISOString()));
    const laptop = recordCompletion(EMPTY_HISTORY, reading("b", t(2).toISOString()));
    const days = new Set(mergeHistory(phone, laptop).readings.map((r) => r.completedAt.slice(0, 10)));
    expect(days).toEqual(new Set(["2026-12-01", "2026-12-02"]));
  });
});

describe("mergeWords: the latest change wins, removals included", () => {
  it("is the union of words saved on each device", () => {
    const phone = saveWord(EMPTY_WORDS, word("axis"), t(1));
    const laptop = saveWord(EMPTY_WORDS, word("orbit"), t(2));
    expect(mergeWords(phone, laptop).words.map((w) => w.term)).toEqual(["axis", "orbit"]);
  });

  it("a review on one device wins over the older copy", () => {
    const both = saveWord(EMPTY_WORDS, word("axis"), t(1));
    const reviewed = reviewWord(both, "axis", true, t(3));
    const merged = mergeWords(both, reviewed);
    expect(merged.words[0]).toMatchObject({ box: 2, reviews: 1 });
    expect(mergeWords(reviewed, both)).toEqual(merged);
  });

  it("a removal on one device is not undone by the other device's older copy", () => {
    const saved = saveWord(EMPTY_WORDS, word("axis"), t(1));
    const removed = removeWord(saved, "axis", t(2));
    const merged = mergeWords(saved, removed);
    expect(merged.words).toEqual([]);
    expect(merged.removed).toEqual([{ term: "axis", at: t(2).toISOString() }]);
  });

  it("saving the word again after the removal brings it back", () => {
    const removed = removeWord(saveWord(EMPTY_WORDS, word("axis"), t(1)), "axis", t(2));
    const savedAgain = saveWord(EMPTY_WORDS, word("Axis"), t(3));
    const merged = mergeWords(removed, savedAgain);
    expect(merged.words.map((w) => w.term)).toEqual(["Axis"]);
    expect(merged.removed).toBeUndefined();
  });

  it("works with lists saved before change times existed", () => {
    const old: WordList = {
      v: 1,
      words: [{ term: "axis", passageId: "p", source: "vocabulary", savedAt: t(1).toISOString(), box: 1, dueAt: t(1).toISOString(), reviews: 0 }],
    };
    expect(mergeWords(old, EMPTY_WORDS).words).toHaveLength(1);
    expect(mergeWords(old, removeWord(old, "axis", t(2))).words).toEqual([]);
  });
});

describe("parseData", () => {
  it("accepts valid data and rejects anything else", () => {
    const data = { history: EMPTY_HISTORY, words: EMPTY_WORDS };
    expect(parseData(data)).toEqual(data);
    expect(parseData({ history: { v: 2 }, words: EMPTY_WORDS })).toBeNull();
    expect(parseData(null)).toBeNull();
  });

  it("mergeData merges both parts", () => {
    const a = { history: recordCompletion(EMPTY_HISTORY, reading("a", t(1).toISOString())) as History, words: saveWord(EMPTY_WORDS, word("axis"), t(1)) };
    const b = { history: EMPTY_HISTORY, words: saveWord(EMPTY_WORDS, word("orbit"), t(1)) };
    const merged = mergeData(a, b);
    expect(merged.history.readings).toHaveLength(1);
    expect(merged.words.words).toHaveLength(2);
  });
});
