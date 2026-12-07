import { describe, expect, it } from "vitest";
import { library } from "@/content";
import { countWords, LENGTHS, wordRange } from "@/lib/ai/lengths";
import { buildPrompt, styleExamples } from "@/lib/ai/prompts";
import { appearsIn, validatePassage } from "@/lib/ai/validatePassage";
import { dayIn, nextMidnight, readCookie } from "@/lib/quota";
import { GeneratedPassage } from "@/lib/schemas/passage";
import { goodPassage } from "../api/fixtures";

describe("lengths", () => {
  it("standard matches the curated library: every curated passage is in its range", () => {
    const { min, max } = wordRange("standard");
    for (const p of library) {
      const words = countWords(p.paragraphs.join(" "));
      expect(words).toBeGreaterThanOrEqual(min);
      expect(words).toBeLessThanOrEqual(max);
    }
  });

  it("counts words, not dashes", () => {
    expect(countWords("hot enough — to melt lead")).toBe(5);
  });
});

describe("validatePassage", () => {
  it("accepts a good passage", () => {
    expect(GeneratedPassage.parse(goodPassage())).toBeTruthy();
    expect(validatePassage(goodPassage(), "standard")).toEqual([]);
  });

  it("rejects the wrong length, with the count", () => {
    expect(validatePassage(goodPassage(), "long")).toEqual(
      expect.arrayContaining([expect.stringMatching(/has 80 words; it must have between 105 and 175/)]),
    );
  });

  it("rejects a vocabulary term that is not in the text word for word", () => {
    const p = goodPassage();
    p.vocabulary[0].term = "admires";
    expect(validatePassage(p, "standard")).toEqual([expect.stringContaining('"admires" does not appear')]);
  });

  it("rejects markup, duplicate options, Arabic that is not Arabic, and the wrong vocabulary count", () => {
    const p = goodPassage();
    p.paragraphs[0] = p.paragraphs[0].replace("hanami", "**hanami**");
    p.comprehensionQuestion.options[1] = p.comprehensionQuestion.options[0];
    p.vocabulary[1].arabic = "drift";
    p.vocabulary.push({ ...p.vocabulary[2], term: "custom" });
    const problems = validatePassage(p, "standard");
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining("paragraph 1 contains markup"),
        expect.stringContaining("options must all be different"),
        expect.stringContaining('Arabic for "drift"'),
        expect.stringContaining("exactly 3 vocabulary items, not 4"),
      ]),
    );
  });

  it("rejects fragments and the wrong number of paragraphs", () => {
    const p = goodPassage();
    p.paragraphs.push("Too short.");
    const problems = validatePassage(p, "standard");
    expect(problems).toEqual(
      expect.arrayContaining([expect.stringContaining("exactly 1 paragraph"), expect.stringContaining("Paragraph 2 is a fragment")]),
    );
  });
});

describe("appearsIn", () => {
  it("matches whole words and phrases, ignoring case", () => {
    expect(appearsIn("Axis", "spin once on its axis, but")).toBe(true);
    expect(appearsIn("in theory", "which means that, In  theory, it")).toBe(true);
    expect(appearsIn("trap", "it traps heat")).toBe(false);
    expect(appearsIn("art", "a start")).toBe(false);
  });
});

describe("prompts", () => {
  it("uses curated passages from the same topic as style examples, one per subtopic first", () => {
    const examples = styleExamples("space");
    expect(examples).toHaveLength(3);
    expect(new Set(examples.slice(0, 2).map((p) => p.subtopicId)).size).toBe(2);
    expect(examples.every((p) => p.topicId === "space")).toBe(true);
  });

  it("states the length targets and lists titles to avoid", () => {
    const prompt = buildPrompt({ topicId: "space", length: "long" });
    expect(prompt).toContain(`about ${LENGTHS.long.words} words`);
    expect(prompt).toContain("exactly 2 paragraphs");
    expect(prompt).toContain("4 to 5 items");
    expect(prompt).toContain('"A day longer than a year"');
    expect(prompt).toContain("No angle was chosen");
  });
});

describe("quota days", () => {
  it("a day runs from midnight to midnight in the quota timezone", () => {
    expect(dayIn("Asia/Riyadh", new Date("2026-12-07T20:59:59Z"))).toBe("2026-12-07");
    expect(dayIn("Asia/Riyadh", new Date("2026-12-07T21:00:00Z"))).toBe("2026-12-08");
    expect(nextMidnight("Asia/Riyadh", new Date("2026-12-07T09:00:00Z")).toISOString()).toBe("2026-12-07T21:00:00.000Z");
  });

  it("handles a daylight-saving change (New York, 2026-03-08)", () => {
    // Midnight on the 9th is EDT (UTC-4), although the 8th began in EST (UTC-5).
    expect(nextMidnight("America/New_York", new Date("2026-03-08T12:00:00Z")).toISOString()).toBe("2026-03-09T04:00:00.000Z");
  });

  it("reads one cookie from the header", () => {
    expect(readCookie("a=1; ss_vid=abc; b=2", "ss_vid")).toBe("abc");
    expect(readCookie(null, "ss_vid")).toBeUndefined();
  });
});
