/**
 * Matching what the reader says against the passage ("Check me").
 * A port of the legacy markSaid(): each heard word is looked for in a small
 * window ahead of a pointer, so the reader can skip a word or two but a
 * common word ("the") cannot jump far ahead in the text.
 */

/** How many words ahead of the pointer a heard word may match (legacy value). */
export const LOOKAHEAD = 6;

/** Lowercase words from a recognition transcript, same character rule as normalizeWord(). */
export function normalizeTranscript(transcript: string): string[] {
  return transcript
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
}

export type MatchResult = {
  /** Token indices newly matched, in order. */
  matched: number[];
  /** Where the next search starts. */
  pointer: number;
};

/**
 * Matches `heard` words against `words` (normalised tokens) starting at
 * `pointer`. Empty tokens (punctuation-only, e.g. "—") never match.
 */
export function matchWords(words: readonly string[], pointer: number, heard: readonly string[]): MatchResult {
  const matched: number[] = [];
  let ptr = pointer;
  for (const h of heard) {
    const end = Math.min(ptr + LOOKAHEAD, words.length);
    for (let j = ptr; j < end; j++) {
      if (words[j] && words[j] === h) {
        matched.push(j);
        ptr = j + 1;
        break;
      }
    }
  }
  return { matched, pointer: ptr };
}

/**
 * Feeds recognition results into matchWords() without counting the same
 * spoken word twice.
 *
 * With interimResults on, the browser re-sends a growing transcript for the
 * same result ("on" → "on venus" → "on venus a single"). The legacy app
 * matched the whole transcript every time, so already-matched words were
 * searched for again further ahead and could underline the wrong word.
 * Here each result remembers how many of its words were consumed. The last
 * word of an interim transcript is held back because it often changes
 * ("venice" → "venus"); a final result consumes everything.
 */
export class SpokenWordTracker {
  private pointer = 0;
  private consumed = new Map<number, number>();

  constructor(private readonly words: readonly string[]) {}

  /** Returns the token indices newly matched by this result. */
  ingest(resultIndex: number, transcript: string, isFinal: boolean): number[] {
    const heard = normalizeTranscript(transcript);
    const already = this.consumed.get(resultIndex) ?? 0;
    const upTo = isFinal ? heard.length : Math.max(heard.length - 1, 0);
    if (upTo <= already) return [];

    const { matched, pointer } = matchWords(this.words, this.pointer, heard.slice(already, upTo));
    this.pointer = pointer;
    this.consumed.set(resultIndex, upTo);
    return matched;
  }

  /** Start over from the first word (restart). */
  reset() {
    this.pointer = 0;
    this.consumed.clear();
  }

  /**
   * A new recognition session numbers its results from 0 again.
   * Keep the pointer (the reader is still mid-passage), forget the results.
   */
  newSession() {
    this.consumed.clear();
  }
}
