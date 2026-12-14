import { describe, expect, it } from "vitest";
import { getPassage, library } from "@/content";
import { pickPassage, poolFor, READERS_SUBTOPIC, selectionFor } from "@/lib/picker";

type Pick = NonNullable<ReturnType<typeof pickPassage>>;

/** A deterministic "random" that walks through the given values. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe("poolFor", () => {
  it("returns a topic's passages, or one subtopic's", () => {
    const all = poolFor(library, { topicId: "space", subtopicId: null });
    const planets = poolFor(library, { topicId: "space", subtopicId: "planets" });
    expect(all.length).toBeGreaterThan(planets.length);
    expect(planets.every((id) => getPassage(id)?.subtopicId === "planets")).toBe(true);
    expect(all).toEqual(expect.arrayContaining(planets));
  });

  it("is empty for an unknown topic", () => {
    expect(poolFor(library, { topicId: "cooking", subtopicId: null })).toEqual([]);
  });
});

describe("pickPassage (legacy choose)", () => {
  const pool = ["a", "b", "c"];

  it("picks with the random value and marks the pick as seen", () => {
    const r = pickPassage(pool, new Set(), null, () => 0.5)!;
    expect(r.id).toBe("b");
    expect([...r.seen]).toEqual(["b"]);
  });

  it("does not change the seen set it was given", () => {
    const seen = new Set(["a"]);
    pickPassage(pool, seen, null, () => 0);
    expect([...seen]).toEqual(["a"]);
  });

  it("never repeats a passage until the whole pool has been read", () => {
    let seen = new Set<string>();
    let current: string | null = null;
    const picked: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r: Pick = pickPassage(pool, seen, current, () => 0.99)!;
      picked.push(r.id);
      seen = r.seen;
      current = r.id;
    }
    expect(new Set(picked).size).toBe(3);
  });

  it("starts a new cycle when everything was seen, without repeating the current passage", () => {
    const r = pickPassage(pool, new Set(pool), "c", () => 0.99)!;
    expect(r.id).not.toBe("c");
    expect([...r.seen]).toEqual([r.id]);
  });

  it("returns the only passage when the pool has one", () => {
    expect(pickPassage(["solo"], new Set(["solo"]), "solo", () => 0)?.id).toBe("solo");
  });

  it("keeps seen passages from other pools", () => {
    const r = pickPassage(pool, new Set(["a", "b", "c", "other"]), null, () => 0)!;
    expect(r.seen.has("other")).toBe(true);
  });

  it("returns null for an empty pool", () => {
    expect(pickPassage([], new Set(), null)).toBeNull();
  });

  it("stays in range even if random() returns 1", () => {
    expect(pool).toContain(pickPassage(pool, new Set(), null, () => 1)?.id);
  });

  it("covers a real subtopic over a session", () => {
    const planets = poolFor(library, { topicId: "space", subtopicId: "planets" });
    let seen = new Set<string>();
    let current: string | null = null;
    const random = sequence(0.1, 0.7, 0.4);
    const picked = planets.map(() => {
      const r: Pick = pickPassage(planets, seen, current, random)!;
      seen = r.seen;
      current = r.id;
      return r.id;
    });
    expect(new Set(picked)).toEqual(new Set(planets));
  });
});

describe("selectionFor", () => {
  const venus = getPassage("a-day-longer-than-a-year")!; // space / planets

  it("keeps a stored selection the passage belongs to", () => {
    expect(selectionFor(venus, { topicId: "space", subtopicId: "planets" })).toEqual({
      topicId: "space",
      subtopicId: "planets",
    });
    expect(selectionFor(venus, { topicId: "space", subtopicId: null })).toEqual({ topicId: "space", subtopicId: null });
  });

  it("falls back to the passage's whole topic", () => {
    expect(selectionFor(venus, null)).toEqual({ topicId: "space", subtopicId: null });
    expect(selectionFor(venus, { topicId: "body", subtopicId: null })).toEqual({ topicId: "space", subtopicId: null });
    expect(selectionFor(venus, { topicId: "space", subtopicId: "stars-and-galaxies" })).toEqual({
      topicId: "space",
      subtopicId: null,
    });
  });
});

describe("shared passages (ADR-28)", () => {
  const shared = { id: "00000000-0000-4000-8000-000000000001", topicId: "space", subtopicId: READERS_SUBTOPIC };

  it("join their topic's 'Anything' pool, and form a 'From readers' pool of their own", () => {
    const all = [...library, shared];
    expect(poolFor(all, { topicId: "space", subtopicId: null })).toContain(shared.id);
    expect(poolFor(all, { topicId: "space", subtopicId: READERS_SUBTOPIC })).toEqual([shared.id]);
    expect(poolFor(all, { topicId: "space", subtopicId: "planets" })).not.toContain(shared.id);
  });

  it("Next after a generated passage stays in 'From readers' when that was the choice", () => {
    const ai = { ...getPassage("a-day-longer-than-a-year")!, id: shared.id, subtopicId: undefined, source: "ai" as const };
    const fromReaders = { topicId: "space", subtopicId: READERS_SUBTOPIC };
    expect(selectionFor(ai, fromReaders)).toEqual(fromReaders);
    expect(selectionFor(ai, { topicId: "space", subtopicId: "planets" })).toEqual({ topicId: "space", subtopicId: null });
  });
});
