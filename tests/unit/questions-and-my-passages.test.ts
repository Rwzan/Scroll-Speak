import { describe, expect, it } from "vitest";
import { library } from "@/content";
import { questions } from "@/content/questions";
import { addPassage, EMPTY_MY_PASSAGES, findPassage, isGeneratedId, MAX_MY_PASSAGES, MyPassages, removePassage } from "@/lib/my-passages";
import { EMPTY_HISTORY, quizScore, recordCompletion, recordQuiz, type ReadingRecord } from "@/lib/progress";
import { ComprehensionQuestion, Passage } from "@/lib/schemas/passage";

describe("curated comprehension questions", () => {
  it("every curated passage has a valid question, and no question is orphaned", () => {
    for (const p of library) {
      expect(p.comprehensionQuestion, p.id).toBeDefined();
      ComprehensionQuestion.parse(p.comprehensionQuestion);
      Passage.parse(p);
    }
    expect(Object.keys(questions).sort()).toEqual(library.map((p) => p.id).sort());
  });

  it("each has four different options", () => {
    for (const p of library) {
      const options = p.comprehensionQuestion!.options.map((o) => o.toLowerCase());
      expect(new Set(options).size, p.id).toBe(4);
    }
  });

  it("the right answer is spread over all four positions", () => {
    const counts = [0, 0, 0, 0];
    for (const p of library) counts[p.comprehensionQuestion!.answerIndex] += 1;
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(6);
  });
});

const ai = (id: string, title = "Picnics under the blossoms"): Passage =>
  Passage.parse({
    ...library[0],
    id,
    title,
    subtopicId: undefined,
    source: "ai",
    subject: "Hanami",
  });

describe("my passages (generated in this browser)", () => {
  const A = "3f2a8c1e-1b2c-4d5e-8f90-123456789abc";
  const B = "9b1d7e2a-0c3f-4a5b-8c6d-0e1f2a3b4c5d";
  const now = new Date("2026-12-08T10:00:00Z");

  it("adds newest first, finds by id, and removes", () => {
    let list = addPassage(EMPTY_MY_PASSAGES, ai(A, "First"), now);
    list = addPassage(list, ai(B, "Second"), now);
    expect(list.passages.map((p) => p.title)).toEqual(["Second", "First"]);
    expect(findPassage(list, A)?.title).toBe("First");
    expect(findPassage(list, A)).not.toHaveProperty("createdAt");
    expect(MyPassages.parse(list)).toEqual(list);
    expect(removePassage(list, A).passages.map((p) => p.id)).toEqual([B]);
  });

  it("adding the same passage again moves it to the top without a duplicate", () => {
    let list = addPassage(EMPTY_MY_PASSAGES, ai(A), now);
    list = addPassage(list, ai(B), now);
    list = addPassage(list, ai(A), now);
    expect(list.passages.map((p) => p.id)).toEqual([A, B]);
  });

  it("keeps at most MAX_MY_PASSAGES, dropping the oldest", () => {
    let list = EMPTY_MY_PASSAGES;
    for (let i = 0; i < MAX_MY_PASSAGES + 5; i++) {
      list = addPassage(list, ai(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`), now);
    }
    expect(list.passages).toHaveLength(MAX_MY_PASSAGES);
    expect(list.passages[0].id.endsWith(String(MAX_MY_PASSAGES + 4).padStart(12, "0"))).toBe(true);
  });

  it("tells generated ids from curated slugs", () => {
    expect(isGeneratedId(A)).toBe(true);
    expect(isGeneratedId("a-day-longer-than-a-year")).toBe(false);
    expect(isGeneratedId("not-a-real-passage")).toBe(false);
  });
});

describe("quiz scores", () => {
  const reading = (passageId: string, completedAt: string): ReadingRecord => ({
    passageId,
    topicId: "space",
    completedAt,
    saidCount: 0,
    wordCount: 90,
  });

  it("stores the first answer on the latest reading of that passage", () => {
    let h = recordCompletion(EMPTY_HISTORY, reading("venus", "2026-12-01T10:00:00Z"));
    h = recordCompletion(h, reading("saturn", "2026-12-01T11:00:00Z"));
    h = recordCompletion(h, reading("venus", "2026-12-02T10:00:00Z"));
    h = recordQuiz(h, "venus", true);
    expect(h.readings.map((r) => r.quizCorrect)).toEqual([undefined, undefined, true]);
  });

  it("a second answer to the same reading does not change the score", () => {
    let h = recordCompletion(EMPTY_HISTORY, reading("venus", "2026-12-01T10:00:00Z"));
    h = recordQuiz(h, "venus", false);
    h = recordQuiz(h, "venus", true);
    expect(h.readings[0].quizCorrect).toBe(false);
  });

  it("ignores an answer for a passage that was never finished", () => {
    expect(recordQuiz(EMPTY_HISTORY, "venus", true)).toBe(EMPTY_HISTORY);
  });

  it("scores answered questions", () => {
    let h = EMPTY_HISTORY;
    for (const [id, ok] of [["a", true], ["b", false], ["c", true]] as const) {
      h = recordQuiz(recordCompletion(h, reading(id, "2026-12-01T10:00:00Z")), id, ok);
    }
    h = recordCompletion(h, reading("d", "2026-12-01T10:00:00Z"));
    expect(quizScore(h)).toEqual({ answered: 3, correct: 2 });
  });
});
