/** Reading speeds offered in the reader (same as the legacy app). */
export const SPEEDS = [
  { label: "Slow", wpm: 110 },
  { label: "Normal", wpm: 140 },
  { label: "Fast", wpm: 170 },
] as const;

export type Wpm = (typeof SPEEDS)[number]["wpm"];
export const DEFAULT_WPM: Wpm = 140;

export function isWpm(value: unknown): value is Wpm {
  return SPEEDS.some((s) => s.wpm === value);
}

/** Countdown before scrolling starts: 3, 2, 1, each shown for this long. */
export const COUNTDOWN_FROM = 3;
export const COUNTDOWN_STEP_MS = 700;

/** Shortest pause between reaching the last line and showing the end screen. */
export const END_DELAY_MS = 900;

/**
 * How long the last line stays on the reading line before the end screen:
 * the time to read its words at the chosen speed (the reader reads the line
 * while it sits on the reading line), and never less than END_DELAY_MS.
 */
export function endHoldMs(wordsOnLastLine: number, wpm: number): number {
  return Math.max(END_DELAY_MS, Math.round((wordsOnLastLine * 60_000) / Math.max(wpm, 1)));
}

/** The reading line sits at 42% of the viewport height. */
export const READING_LINE_RATIO = 0.42;

/** Time to read `wordCount` words at `wpm`, in milliseconds. */
export function durationMs(wordCount: number, wpm: number): number {
  if (wordCount <= 0 || wpm <= 0) return 0;
  return (wordCount / wpm) * 60_000;
}

/** Fraction of the passage read, clamped to [0, 1]. */
export function progressAt(elapsed: number, duration: number): number {
  if (duration <= 0) return 1;
  return Math.min(Math.max(elapsed / duration, 0), 1);
}

/**
 * Keeps the reader at the same place in the text when the duration changes
 * (speed change or re-measure): same fraction, new duration.
 */
export function rescaleElapsed(elapsed: number, oldDuration: number, newDuration: number): number {
  if (oldDuration <= 0) return 0;
  return (elapsed / oldDuration) * newDuration;
}

export function readingLineY(viewportHeight: number): number {
  return Math.round(viewportHeight * READING_LINE_RATIO);
}

export type ScrollLayout = {
  /** translateY at progress 0: the first line's middle sits on the reading line. */
  y0: number;
  /** How far the text travels from the first line to the last line. */
  distance: number;
};

/** Legacy `measure()`: where the text starts and how far it scrolls. */
export function scrollLayout(lineY: number, firstTop: number, lastTop: number, lineHeight: number): ScrollLayout {
  return {
    y0: lineY - firstTop - lineHeight * 0.5,
    distance: Math.max(lastTop - firstTop, 1),
  };
}

/** translateY of the text for a given progress. */
export function offsetAt(progress: number, layout: ScrollLayout): number {
  return layout.y0 - layout.distance * progress;
}

/** The progress (0–1) at which a line whose top is `lineTop` sits on the reading line. */
export function progressForLine(lineTop: number, firstTop: number, distance: number): number {
  if (distance <= 0) return 0;
  return Math.min(Math.max((lineTop - firstTop) / distance, 0), 1);
}

/** 83_400 ms → "1:23". Rounds down to the second. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Text sizes for the reader (multipliers of the base size), persisted under "textScale". */
export const TEXT_SCALES = [0.85, 1, 1.15, 1.3] as const;
export type TextScale = (typeof TEXT_SCALES)[number];
export const DEFAULT_TEXT_SCALE: TextScale = 1;

export function isTextScale(value: unknown): value is TextScale {
  return TEXT_SCALES.some((s) => s === value);
}
