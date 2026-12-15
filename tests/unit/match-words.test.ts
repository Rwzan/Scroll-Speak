import { describe, expect, it } from "vitest";
import { getPassage } from "@/content";
import { LOOKAHEAD, matchWords, normalizeTranscript, SpokenWordTracker } from "@/lib/speech/matchWords";
import { missedWords } from "@/lib/speech/missedWords";
import { normalizeWord, tokenize } from "@/lib/teleprompter/tokenize";

const words = (text: string) => tokenize([text]).map((t) => t.normalized);

describe("normalizeTranscript", () => {
  it("lowercases, strips punctuation and splits", () => {
    expect(normalizeTranscript("On Venus, a single-day  lasts!")).toEqual(["on", "venus", "a", "singleday", "lasts"]);
  });

  it("treats curly apostrophes like straight ones, as normalizeWord does", () => {
    expect(normalizeTranscript("the world’s oldest")).toEqual(["the", "world's", "oldest"]);
    expect(normalizeWord("world’s")).toBe("world's");
  });

  it("returns nothing for silence", () => {
    expect(normalizeTranscript("   ")).toEqual([]);
  });
});

describe("matchWords (legacy markSaid)", () => {
  const passage = words("On Venus, a single day lasts longer than a whole year.");

  it("matches words in order and advances the pointer", () => {
    expect(matchWords(passage, 0, ["on", "venus", "a"])).toEqual({ matched: [0, 1, 2], pointer: 3 });
  });

  it("lets the reader skip a few words", () => {
    expect(matchWords(passage, 0, ["single", "day"])).toEqual({ matched: [3, 4], pointer: 5 });
  });

  it(`does not jump more than ${LOOKAHEAD} words ahead`, () => {
    // "year" is word 10; from pointer 0 the window is words 0–5.
    expect(matchWords(passage, 0, ["year"])).toEqual({ matched: [], pointer: 0 });
    expect(matchWords(passage, 5, ["year"])).toEqual({ matched: [10], pointer: 11 });
  });

  it("matches a repeated word at its next occurrence, not an earlier one", () => {
    // "a" appears at 2 and 8
    expect(matchWords(passage, 3, ["a"]).matched).toEqual([8]);
  });

  it("ignores unknown words and keeps going", () => {
    expect(matchWords(passage, 0, ["um", "on", "uh", "venus"]).matched).toEqual([0, 1]);
  });

  it("never matches punctuation-only tokens", () => {
    const dash = words("hot — enough");
    expect(dash).toEqual(["hot", "", "enough"]);
    expect(matchWords(dash, 0, ["", "enough"]).matched).toEqual([2]);
  });

  it("stops at the end of the passage", () => {
    expect(matchWords(passage, passage.length, ["year"])).toEqual({ matched: [], pointer: passage.length });
  });
});

describe("SpokenWordTracker", () => {
  const passage = words("On Venus, a single day lasts longer than a whole year.");

  it("does not count a growing interim transcript twice", () => {
    const t = new SpokenWordTracker(passage);
    // Interim results hold back their last word, which may still change.
    expect(t.ingest(0, "on", false)).toEqual([]);
    expect(t.ingest(0, "on venus", false)).toEqual([0]);
    expect(t.ingest(0, "on venus a single", false)).toEqual([1, 2]);
    expect(t.ingest(0, "on venus a single day", true)).toEqual([3, 4]);
    // Re-sending the same final result changes nothing.
    expect(t.ingest(0, "on venus a single day", true)).toEqual([]);
  });

  it("avoids the legacy bug where re-sent words matched further ahead", () => {
    // Legacy re-matched "a" from the start of every interim transcript; after
    // the reader had said "a single", the second "a" (word 8) got underlined.
    const legacy = (heard: string[][]) => {
      let ptr = 0;
      const all: number[] = [];
      for (const h of heard) {
        const r = matchWords(passage, ptr, h);
        ptr = r.pointer;
        all.push(...r.matched);
      }
      return all;
    };
    expect(legacy([["a", "single"], ["a", "single", "day"]])).toContain(8);

    const t = new SpokenWordTracker(passage);
    t.ingest(0, "on venus", true);
    const matched = [...t.ingest(1, "a single day", false), ...t.ingest(1, "a single day lasts", false)];
    expect(matched).toEqual([2, 3, 4]);
  });

  it("uses a correction that arrives before a word is consumed", () => {
    const t = new SpokenWordTracker(passage);
    expect(t.ingest(0, "on venice", false)).toEqual([0]);
    expect(t.ingest(0, "on venus", true)).toEqual([1]);
  });

  it("keeps the place across recognition sessions", () => {
    const t = new SpokenWordTracker(passage);
    t.ingest(0, "on venus a", true);
    t.newSession(); // Chrome restarted recognition after a silence: indices restart at 0
    expect(t.ingest(0, "single day", true)).toEqual([3, 4]);
  });

  it("starts over after reset", () => {
    const t = new SpokenWordTracker(passage);
    t.ingest(0, "on venus a single", true);
    t.reset();
    expect(t.ingest(0, "on venus", true)).toEqual([0, 1]);
  });

  it("follows a reader through a whole curated passage", () => {
    const passage = getPassage("a-day-longer-than-a-year")!;
    const tokens = tokenize(passage.paragraphs);
    const t = new SpokenWordTracker(tokens.map((x) => x.normalized));
    const spoken = passage.paragraphs[0].replace(/—/g, " ");
    // Read it in chunks of 7 words, each as one final result.
    const chunks = spoken.split(/\s+/).reduce<string[][]>((acc, w, i) => {
      (acc[Math.floor(i / 7)] ??= []).push(w);
      return acc;
    }, []);
    const matched = chunks.flatMap((chunk, i) => t.ingest(i, chunk.join(" "), true));
    const speakable = tokens.filter((x) => x.normalized).length;
    expect(matched).toHaveLength(speakable);
  });
});

describe("missedWords (end screen practise list)", () => {
  const tokens = tokenize(["On Venus, a single day lasts longer than a whole year. The day lasts."]);

  it("lists words not heard, in reading order, each once, without short function words", () => {
    const said = new Set([0, 1, 2]); // "On Venus, a"
    expect(missedWords(tokens, said)).toEqual(["single", "day", "lasts", "longer", "whole", "year"]);
  });

  it("is empty when everything was said", () => {
    expect(missedWords(tokens, new Set(tokens.map((t) => t.index)))).toEqual([]);
  });

  it("caps the list", () => {
    expect(missedWords(tokens, new Set(), 2)).toEqual(["Venus", "single"]);
  });

  it("leaves out numbers and very common words, and keeps at most 8 by default", () => {
    const more = tokenize(["Around 465 degrees, like a blanket, the thick atmosphere traps heat over every planet surface, keeping oceans boiling, burning, glowing, shining."]);
    const list = missedWords(more, new Set());
    expect(list).not.toContain("465");
    expect(list).not.toContain("Around");
    expect(list).not.toContain("like");
    expect(list.length).toBeLessThanOrEqual(8);
  });
});
