import { describe, expect, it } from "vitest";
import { getPassage, getPassages, getTopic, isTopicId, library, TOPIC_IDS, topicIconShapes, topics } from "@/content";
import { Passage } from "@/lib/schemas/passage";

const ARABIC = /[؀-ۿ]/;

describe("curated library", () => {
  it("has the 32 passages from the original app", () => {
    expect(library).toHaveLength(32);
  });

  it.each(library.map((p) => [p.id, p] as const))("%s is a valid Passage", (_id, passage) => {
    expect(() => Passage.parse(passage)).not.toThrow();
  });

  it("uses unique passage ids", () => {
    expect(new Set(library.map((p) => p.id)).size).toBe(library.length);
  });

  it("marks every passage as curated", () => {
    expect(library.every((p) => p.source === "curated")).toBe(true);
  });

  it("links every passage to an existing topic and subtopic", () => {
    for (const p of library) {
      const topic = getTopic(p.topicId);
      expect(topic, p.id).toBeDefined();
      expect(topic!.subtopics.map((s) => s.id), p.id).toContain(p.subtopicId);
    }
  });

  it("gives every vocabulary entry an Arabic translation", () => {
    for (const p of library) {
      for (const v of p.vocabulary) expect(v.arabic, `${p.id}: ${v.term}`).toMatch(ARABIC);
    }
  });
});

describe("topics", () => {
  it("has the 8 original topics in order", () => {
    expect(TOPIC_IDS).toEqual(["space", "body", "history", "mind", "nature", "money", "lang", "tech"]);
    expect(topics.map((t) => t.id)).toEqual([...TOPIC_IDS]);
  });

  it("has a hex colour, an icon and at least one passage per subtopic", () => {
    for (const t of topics) {
      expect(t.color, t.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(topicIconShapes[t.id], t.id).toBeDefined();
      expect(t.subtopics.length, t.id).toBeGreaterThan(0);
      for (const s of t.subtopics) expect(getPassages(t.id, s.id).length, `${t.id}/${s.id}`).toBeGreaterThan(0);
    }
  });

  it("uses unique subtopic ids within each topic", () => {
    for (const t of topics) expect(new Set(t.subtopics.map((s) => s.id)).size, t.id).toBe(t.subtopics.length);
  });
});

describe("lookups", () => {
  it("finds a passage by id", () => {
    expect(getPassage("a-day-longer-than-a-year")?.title).toBe("A day longer than a year");
    expect(getPassage("missing")).toBeUndefined();
  });

  it("filters passages by topic and subtopic, keeping library order", () => {
    const space = getPassages("space");
    expect(space.every((p) => p.topicId === "space")).toBe(true);
    expect(getPassages("space", "planets").every((p) => p.subtopicId === "planets")).toBe(true);
    expect(space.map((p) => p.id)).toEqual(library.filter((p) => p.topicId === "space").map((p) => p.id));
  });

  it("recognises topic ids", () => {
    expect(isTopicId("space")).toBe(true);
    expect(isTopicId("cooking")).toBe(false);
  });
});
