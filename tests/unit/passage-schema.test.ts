import { describe, expect, it } from "vitest";
import { GeneratedPassage, GenerateRequest, Passage } from "@/lib/schemas/passage";

const vocab = [
  { term: "ceremony", definition: "a formal event", arabic: "مراسم", partOfSpeech: "noun" as const },
  { term: "guest", definition: "a visitor", arabic: "ضيف", partOfSpeech: "noun" as const },
  { term: "bow", definition: "to bend forward", arabic: "ينحني", partOfSpeech: "verb" as const },
];

const question = {
  question: "What is served?",
  options: ["Tea", "Coffee", "Juice", "Water"],
  answerIndex: 0,
  explanation: "The passage says tea is served.",
};

const generated = {
  title: "The way of tea",
  subject: "Tea ceremonies in Japan",
  paragraphs: ["A tea ceremony is a calm and careful ritual where a host prepares tea for a guest."],
  vocabulary: vocab,
  comprehensionQuestion: question,
};

describe("Passage", () => {
  const base = { ...generated, id: "the-way-of-tea", topicId: "lang", source: "curated" as const };

  it("accepts a curated passage without the optional fields", () => {
    const { subject: _s, comprehensionQuestion: _q, ...curated } = base;
    expect(Passage.safeParse(curated).success).toBe(true);
  });

  it("accepts slugs and UUIDs as ids and rejects anything else", () => {
    expect(Passage.safeParse({ ...base, id: "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b" }).success).toBe(true);
    expect(Passage.safeParse({ ...base, id: "Has Spaces" }).success).toBe(false);
    expect(Passage.safeParse({ ...base, id: "-leading-dash" }).success).toBe(false);
  });

  it("requires 3 to 5 vocabulary entries and 1 to 3 paragraphs", () => {
    expect(Passage.safeParse({ ...base, vocabulary: vocab.slice(0, 2) }).success).toBe(false);
    expect(Passage.safeParse({ ...base, paragraphs: [] }).success).toBe(false);
    expect(Passage.safeParse({ ...base, paragraphs: ["a", "b", "c", "d"] }).success).toBe(false);
  });
});

describe("GeneratedPassage", () => {
  it("accepts complete model output", () => {
    expect(GeneratedPassage.safeParse(generated).success).toBe(true);
  });

  it("requires subject, comprehension question and part of speech", () => {
    const { subject: _s, ...noSubject } = generated;
    const { comprehensionQuestion: _q, ...noQuestion } = generated;
    const noPos = { ...generated, vocabulary: vocab.map(({ partOfSpeech: _p, ...v }) => v) };
    expect(GeneratedPassage.safeParse(noSubject).success).toBe(false);
    expect(GeneratedPassage.safeParse(noQuestion).success).toBe(false);
    expect(GeneratedPassage.safeParse(noPos).success).toBe(false);
  });

  it("requires exactly 4 options and an answer index in range", () => {
    const three = { ...generated, comprehensionQuestion: { ...question, options: ["a", "b", "c"] } };
    const outOfRange = { ...generated, comprehensionQuestion: { ...question, answerIndex: 4 } };
    expect(GeneratedPassage.safeParse(three).success).toBe(false);
    expect(GeneratedPassage.safeParse(outOfRange).success).toBe(false);
  });
});

describe("GenerateRequest", () => {
  it("defaults length to standard and has no level field", () => {
    const parsed = GenerateRequest.parse({ topicId: "lang" });
    expect(parsed).toEqual({ topicId: "lang", length: "standard" });
  });

  it("trims and caps the free-text fields", () => {
    expect(GenerateRequest.parse({ topicId: "lang", region: "  Levant " }).region).toBe("Levant");
    expect(GenerateRequest.safeParse({ topicId: "lang", subject: "x".repeat(121) }).success).toBe(false);
    expect(GenerateRequest.safeParse({ topicId: "lang", region: "x".repeat(61) }).success).toBe(false);
  });

  it("rejects unknown lengths", () => {
    expect(GenerateRequest.safeParse({ topicId: "lang", length: "huge" }).success).toBe(false);
  });
});
