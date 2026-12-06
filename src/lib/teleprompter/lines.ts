/** The distinct line positions (word offsetTops), sorted top to bottom. */
export function uniqueLineTops(wordTops: readonly number[]): number[] {
  return [...new Set(wordTops)].sort((a, b) => a - b);
}

/**
 * The y position inside the text (relative to its top) that is currently
 * under the reading line, for a text translated by `offsetY`.
 */
export function textYUnderLine(lineY: number, offsetY: number, lineHeight: number): number {
  return lineY - offsetY - lineHeight * 0.5;
}

/** The line top closest to `y`. On a tie, the earlier line wins. Returns -1 if there are no lines. */
export function nearestLine(lineTops: readonly number[], y: number): number {
  let best = -1;
  let bestDistance = Infinity;
  for (const top of lineTops) {
    const d = Math.abs(top - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = top;
    }
  }
  return best;
}

export type WordState = "done" | "now" | "ahead";

/** Words on the current line are "now", lines above it are "done". */
export function wordState(wordTop: number, currentLineTop: number): WordState {
  if (wordTop === currentLineTop) return "now";
  return wordTop < currentLineTop ? "done" : "ahead";
}
