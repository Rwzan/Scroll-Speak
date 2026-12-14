import { describe, expect, it } from "vitest";
import { library } from "@/content";
import { nearestLine, textYUnderLine, uniqueLineTops, wordState } from "@/lib/teleprompter/lines";
import {
  DEFAULT_WPM,
  durationMs,
  END_DELAY_MS,
  endHoldMs,
  formatClock,
  isTextScale,
  isWpm,
  offsetAt,
  progressAt,
  progressForLine,
  readingLineY,
  rescaleElapsed,
  scrollLayout,
  SPEEDS,
  TEXT_SCALES,
} from "@/lib/teleprompter/timing";
import {
  groupByParagraph,
  normalizeWord,
  speakableWord,
  speechText,
  tokenAtChar,
  tokenize,
} from "@/lib/teleprompter/tokenize";

describe("tokenize", () => {
  it("splits on whitespace with one global index across paragraphs", () => {
    const tokens = tokenize(["Hello  world.", "Second\nparagraph here"]);
    expect(tokens.map((t) => [t.index, t.text, t.paragraph])).toEqual([
      [0, "Hello", 0],
      [1, "world.", 0],
      [2, "Second", 1],
      [3, "paragraph", 1],
      [4, "here", 1],
    ]);
  });

  it("ignores leading, trailing and empty whitespace", () => {
    expect(tokenize(["  a b  ", ""]).map((t) => t.text)).toEqual(["a", "b"]);
  });

  it("matches the legacy word count for every curated passage", () => {
    for (const p of library) {
      expect(tokenize(p.paragraphs), p.id).toHaveLength(p.paragraphs[0].split(/\s+/).length);
    }
  });

  it("groups tokens back into paragraphs", () => {
    const groups = groupByParagraph(tokenize(["a b", "c"]));
    expect(groups.map((g) => g.map((t) => t.text))).toEqual([["a", "b"], ["c"]]);
  });
});

describe("word normalisation (legacy rules)", () => {
  it.each([
    ["Venus,", "venus"],
    ["Sun's", "sun's"],
    ["“Hello”", "hello"],
    ["465", "465"],
    ["—", ""],
  ])("normalizeWord(%s) = %s", (input, expected) => {
    expect(normalizeWord(input)).toBe(expected);
  });

  it.each([
    ["blanket,", "blanket"],
    ["well-known.", "well-known"],
    ["don't!", "don't"],
  ])("speakableWord(%s) = %s", (input, expected) => {
    expect(speakableWord(input)).toBe(expected);
  });
});

describe("timing", () => {
  it("offers the legacy speeds with Normal as default", () => {
    expect(SPEEDS.map((s) => s.wpm)).toEqual([110, 140, 170]);
    expect(DEFAULT_WPM).toBe(140);
    expect(isWpm(170)).toBe(true);
    expect(isWpm(150)).toBe(false);
    expect(isWpm("140")).toBe(false);
  });

  it("computes reading duration from word count and speed", () => {
    expect(durationMs(140, 140)).toBe(60_000);
    expect(durationMs(85, 170)).toBe(30_000);
    expect(durationMs(0, 140)).toBe(0);
  });

  it("clamps progress to [0, 1]", () => {
    expect(progressAt(500, 1000)).toBe(0.5);
    expect(progressAt(-5, 1000)).toBe(0);
    expect(progressAt(2000, 1000)).toBe(1);
    expect(progressAt(0, 0)).toBe(1);
  });

  it("keeps the same place in the text when the speed changes", () => {
    const slow = durationMs(100, 110);
    const fast = durationMs(100, 170);
    const elapsed = slow * 0.4;
    expect(progressAt(rescaleElapsed(elapsed, slow, fast), fast)).toBeCloseTo(0.4);
    expect(rescaleElapsed(123, 0, fast)).toBe(0);
  });

  it("puts the reading line at 42% of the viewport", () => {
    expect(readingLineY(1000)).toBe(420);
    expect(readingLineY(601)).toBe(252);
  });

  it("starts with the first line on the reading line and ends with the last", () => {
    const lineY = 300;
    const lineHeight = 60;
    const firstTop = 50;
    const lastTop = 350;
    const layout = scrollLayout(lineY, firstTop, lastTop, lineHeight);
    // The middle of a line at `top` sits at top + offset + lineHeight/2 on screen.
    const middleOnScreen = (top: number, progress: number) => top + offsetAt(progress, layout) + lineHeight / 2;
    expect(middleOnScreen(firstTop, 0)).toBe(lineY);
    expect(middleOnScreen(lastTop, 1)).toBe(lineY);
  });

  it("never scrolls a zero distance (single-line text)", () => {
    expect(scrollLayout(300, 50, 50, 60).distance).toBe(1);
  });
});

describe("endHoldMs: the last line stays long enough to read it", () => {
  it("is the time to read the last line's words at the chosen speed", () => {
    expect(endHoldMs(7, 140)).toBe(3000);
    expect(endHoldMs(7, 110)).toBeGreaterThan(endHoldMs(7, 170)); // slower speed, longer hold
  });

  it("never drops below the short end pause", () => {
    expect(endHoldMs(1, 170)).toBe(END_DELAY_MS);
    expect(endHoldMs(0, 140)).toBe(END_DELAY_MS);
  });
});

describe("lines", () => {
  it("de-duplicates and sorts word tops", () => {
    expect(uniqueLineTops([60, 0, 0, 60, 120, 0])).toEqual([0, 60, 120]);
  });

  it("finds the line nearest to a position, earlier line on ties", () => {
    const tops = [0, 60, 120];
    expect(nearestLine(tops, 10)).toBe(0);
    expect(nearestLine(tops, 95)).toBe(120);
    expect(nearestLine(tops, 30)).toBe(0);
    expect(nearestLine(tops, 1000)).toBe(120);
    expect(nearestLine([], 10)).toBe(-1);
  });

  it("converts the reading line to a position inside the text", () => {
    expect(textYUnderLine(300, -100, 60)).toBe(370);
  });

  it("marks words before, on and after the current line", () => {
    expect(wordState(0, 60)).toBe("done");
    expect(wordState(60, 60)).toBe("now");
    expect(wordState(120, 60)).toBe("ahead");
  });
});

describe("seeking and clocks", () => {
  it("maps a line to the progress that puts it on the reading line", () => {
    expect(progressForLine(50, 50, 300)).toBe(0);
    expect(progressForLine(200, 50, 300)).toBe(0.5);
    expect(progressForLine(350, 50, 300)).toBe(1);
    expect(progressForLine(999, 50, 300)).toBe(1);
    expect(progressForLine(10, 50, 300)).toBe(0);
    expect(progressForLine(10, 50, 0)).toBe(0);
  });

  it("formats elapsed time as m:ss", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(9_999)).toBe("0:09");
    expect(formatClock(83_400)).toBe("1:23");
    expect(formatClock(-5)).toBe("0:00");
  });

  it("offers text sizes around 1", () => {
    expect(TEXT_SCALES).toContain(1);
    expect(isTextScale(1.15)).toBe(true);
    expect(isTextScale(2)).toBe(false);
  });
});

describe("speech text and word boundaries", () => {
  const tokens = tokenize(["On Venus, a day.", "Next one"]);
  const { text, starts } = speechText(tokens);

  it("joins words with spaces and paragraphs with a blank line", () => {
    expect(text).toBe("On Venus, a day.\n\nNext one");
  });

  it("records where each word starts", () => {
    expect(starts.map((s, i) => text.slice(s, s + tokens[i].text.length))).toEqual(tokens.map((t) => t.text));
  });

  it("maps a boundary char index back to its word", () => {
    expect(tokenAtChar(starts, 0)).toBe(0); // "On"
    expect(tokenAtChar(starts, 3)).toBe(1); // "Venus,"
    expect(tokenAtChar(starts, 5)).toBe(1); // inside "Venus,"
    expect(tokenAtChar(starts, text.indexOf("Next"))).toBe(4);
    expect(tokenAtChar(starts, text.length + 10)).toBe(5);
    expect(tokenAtChar([], 0)).toBe(-1);
  });

  it("covers every curated passage exactly", () => {
    for (const p of library) {
      const t = tokenize(p.paragraphs);
      const s = speechText(t);
      t.forEach((tok, i) => expect(tokenAtChar(s.starts, s.starts[i])).toBe(i));
    }
  });
});
